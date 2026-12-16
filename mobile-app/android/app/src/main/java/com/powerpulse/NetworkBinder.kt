package com.powerpulse

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.ParcelFileDescriptor
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.NetworkInterface

/**
 * 为原生 socket 按目标地址族挑选合适的网络并绑定（目前供 WOL 的 UDP socket 使用）。
 *
 * 背景：手机可能同时连着 WiFi 与移动数据，例如 WiFi 只有 IPv4、移动数据 IPv4+IPv6 双栈。
 * 原生 socket 若不绑定网络，Android 会按默认网络（通常是 WiFi）发包，目标为 IPv6 地址时
 * sendto 直接 ENETUNREACH 报错。ConnectivityManager 的 Network#bindSocket 是非 root 应用
 * 选网的官方途径（SO_BINDTODEVICE 对非 root 应用会被内核 EPERM 拒绝，无法选网）。
 *
 * 选网规则（与产品需求一致）：
 *  - 目标是 IPv4：优先 WiFi；WiFi 不支持 IPv4 时退到任意支持 IPv4 的网络（如移动数据）。
 *  - 目标是 IPv6：WiFi 支持 IPv6 才用 WiFi；否则使用支持 IPv6 的网络（如移动数据）。
 */
object NetworkBinder {

    init {
        // 确保包含 JNI 符号（nativeStoreClass）的原生库已加载。
        // 与 RN 加载的是同一个库名，loadLibrary 幂等，重复调用无副作用。
        runCatching { System.loadLibrary("appmodules") }
    }

    @Volatile
    private var appContext: Context? = null

    /**
     * 持有已 adopt 的 ParcelFileDescriptor，防止其被 GC 时 finalizer 关掉底层 socket fd。
     * Network#bindSocket 只读取 fd 号交给 netd，fd 本身仍归 native 所有，绝不能 close。
     */
    private val retainedFds = ArrayList<ParcelFileDescriptor>()

    /** 由 MainApplication.onCreate 调用，保存应用 Context 并把本类缓存给 native 侧。 */
    fun init(context: Context) {
        appContext = context.applicationContext
        nativeStoreClass(javaClass)
    }

    /**
     * 把 [fd] 描述的 socket 绑定到与目标地址族匹配的网络。由 C++ 通过 JNI 调用
     * （本类经 nativeStoreClass 缓存，ProGuard 需 keep，见 proguard-rules.pro）。
     *
     * @param fd 原生 socket 文件描述符
     * @param family AF_INET(2) 或 AF_INET6(10)
     * @return 所选网络的接口索引（供 IPv6 link-local/组播的 scope_id 使用）；
     *         找不到合适网络或绑定失败返回 -1（native 侧将退回系统默认路由）
     */
    @JvmStatic
    fun bindSocket(fd: Int, family: Int): Int {
        val cm = appContext?.getSystemService(ConnectivityManager::class.java) ?: return -1
        // 地址族是否支持：直接看该网络的链路地址里有没有对应族的地址
        // （NetworkCapabilities 没有 NOT_INET/NOT_V6 常量，且比能力标志更准确）。
        val candidates = cm.allNetworks.mapNotNull { network ->
            val caps = cm.getNetworkCapabilities(network) ?: return@mapNotNull null
            val lp = cm.getLinkProperties(network) ?: return@mapNotNull null
            val familySupported = lp.linkAddresses.any { linkAddress ->
                if (family == 10) { // AF_INET6
                    linkAddress.address is Inet6Address
                } else { // AF_INET
                    linkAddress.address is Inet4Address
                }
            }
            if (familySupported) network to caps else null
        }
        // 优先 WiFi，其次任意满足地址族的网络。
        val (network, caps) =
            candidates.firstOrNull { it.second.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) }
                ?: candidates.firstOrNull()
                ?: return -1
        return try {
            val pfd = ParcelFileDescriptor.adoptFd(fd)
            synchronized(retainedFds) { retainedFds.add(pfd) }
            network.bindSocket(pfd.fileDescriptor)
            // 取所选网络的接口索引（IPv6 link-local/组播的 scope_id 用）。
            // LinkProperties.getInterfaceName() 要 API 29+，minSdk 24 下改用
            // 链路地址反查 NetworkInterface.getIndex()，全版本可用。
            cm.getLinkProperties(network)?.linkAddresses
                ?.firstNotNullOfOrNull { NetworkInterface.getByInetAddress(it.address)?.index }
                ?: -1
        } catch (e: Exception) {
            -1
        }
    }

    /** 把本类的 Class 对象缓存到 native（避免 C++ 在 attach 的线程上 FindClass 失败）。 */
    private external fun nativeStoreClass(cls: Class<*>)
}