#include "NativeModule.h"
namespace facebook::react
{
NativeModule::NativeModule(std::shared_ptr<CallInvoker> jsInvoker) : NativeModuleCxxSpec(std::move(jsInvoker))
{
}
bool NativeModule::ValidMac(jsi::Runtime &rt, std::string input)
{
    return ValidateMACAddr(const_cast<char *>(input.c_str()));
}
bool NativeModule::ValidIp(jsi::Runtime &rt, std::string input)
{
    int valid = DetermineIPVersion(input.c_str());
    return valid == 4 || valid == 6;
}
void NativeModule::SendWOL(jsi::Runtime &rt, std::string mac_addr, std::string ip_addr, std::string port,
                           std::string passwd)
{
    // 原生层任何失败（socket 创建失败、sendto 报 ENETUNREACH/EINVAL 等）都会抛
    // std::system_error / std::invalid_argument。C++ 异常若直接穿出 JSI host function，
    // 不会被转成 JS 异常，最终触发 std::terminate -> SIGABRT，应用闪退（JS 侧的
    // try/catch 也接不到）。这里统一捕获并转成 jsi::JSError 抛回 JS，让 wakeButton
    // 的 try/catch 正常弹出「发送失败」提示，而不是崩溃。
    try {
        AWakeOnLAN a_wake_on_lan{ip_addr.length() ? const_cast<char *>(ip_addr.c_str()) : nullptr,
                                 port.length() ? const_cast<char *>(port.c_str()) : nullptr,
                                 mac_addr.length() ? const_cast<char *>(mac_addr.c_str()) : nullptr,
                                 passwd.length() ? const_cast<char *>(passwd.c_str()) : nullptr, false};
        a_wake_on_lan.SendMagicPacket();
    } catch (const std::exception &e) {
        throw jsi::JSError(rt, e.what());
    } catch (...) {
        throw jsi::JSError(rt, "SendWOL failed with an unknown error");
    }
}
}
