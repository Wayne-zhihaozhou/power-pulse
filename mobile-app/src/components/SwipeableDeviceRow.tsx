import React, { useRef, useState, useMemo } from 'react';
import {
  Animated,
  Alert,
  PanResponder,
  Text,
  TouchableOpacity,
  View,
  type LayoutChangeEvent,
  type TextStyle,
} from 'react-native';
import NativeModule from '../../specs/NativeModule';
import NativeSsh from '../../specs/NativeSsh';
import { CustomButton } from './CustomButton';
import { dynamicDeviceFlatListStyles } from '../styles/flatList';
import type { DeviceType } from '../types/device';
import { getColors } from '../styles/base';

interface SwipeableDeviceRowProps {
  item: DeviceType;
  index: number;
  onEdit: (device: DeviceType) => void;
  onDelete: (id: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  getRowHeight: (index: number) => number;
  deviceCount: number;
  onDragStateChange: (isDragging: boolean) => void;
  onLayout: (event: LayoutChangeEvent) => void;
}

// 左滑露出的操作区宽度；卡片恰好整体左移该距离即可完全露出底部操作层。
const REVEAL_W = 176;
// 释放手指时判定“打开”需要的横向滑动距离（px）。
const REVEAL_THRESHOLD = 80;
// 超出可滑动范围时的弹性阻力系数：只对越界部分的一小段做阻尼，产生轻微回弹而非硬顶。
const SWIPE_RESISTANCE = 0.45;
const LONG_PRESS_MS = 260;

type GestureMode = 'idle' | 'swipe' | 'drag';

export const SwipeableDeviceRow = ({
  item,
  index,
  onEdit,
  onDelete,
  onReorder,
  getRowHeight,
  deviceCount,
  onDragStateChange,
  onLayout,
}: SwipeableDeviceRowProps) => {
  const styles = dynamicDeviceFlatListStyles();
  const colors = getColors();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);

  // 卡片整体平移量（translateX）：0=闭合，-REVEAL_W=完全左滑露出操作。
  const pan = useRef(new Animated.Value(0)).current;
  // 按钮透明度：直接用 setValue 驱动（与 translateX 同机制），拖动时逐帧实时淡出、松手随 spring 同步收尾。
  // 不用 interpolate 派生值，因其在 setValue 期间不会实时推送给动画组件。
  const btnFade = useRef(new Animated.Value(1)).current;
  const dragRef = useRef({
    mode: 'idle' as GestureMode,
    grantTime: 0,
    startY: 0,
    startIndex: -1,
    targetIndex: -1,
    // 本次手势开始时的绝对平移量（用于从“已打开”状态重新拖拽时计算绝对位置）。
    startPan: 0,
  });

  // 拖拽过程中实时跟随手指：把“绝对平移量”写入 pan（不做逐帧 timing 动画），
  // 越界部分做弹性阻尼，避免卡片滑出屏幕或硬顶。输入为基于 startPan 的绝对坐标。
  const clampSwipeX = (x: number): number => {
    if (x > 0) {
      return Math.min(x * 0.5, 8);
    }
    if (x < -REVEAL_W) {
      const over = x + REVEAL_W;
      return -REVEAL_W + over * SWIPE_RESISTANCE;
    }
    return x;
  };

  const snapTo = (target: number, open: boolean) => {
    Animated.spring(pan, {
      toValue: target,
      useNativeDriver: true,
      friction: open ? 10 : 18,
    }).start();
    // 关闭（open=false）时同时恢复按钮不透明。tap / terminate 走这条非滑动关闭路径，
    // 此前只复位 pan、漏掉 btnFade，导致闭合后唤醒/关机按钮仍停在透明度 0、无法恢复显示。
    if (!open) {
      Animated.spring(btnFade, {
        toValue: 1,
        useNativeDriver: true,
        friction: 18,
      }).start();
    }
  };

  const buildMessage = (it: DeviceType) => {
    const fields = [];
    if (it.name) fields.push(`名称：${it.name}`);
    if (it.macAddr) fields.push(`MAC：${it.macAddr}`);
    if (it.macAddr2) fields.push(`MAC2：${it.macAddr2}`);
    if (it.ipAddr) fields.push(`网关：${it.ipAddr}`);
    if (it.port) fields.push(`端口：${it.port}`);
    if (it.passwd) fields.push('SecureON：已设置');
    return fields.join('\n');
  };

  const wakeButton = (it: DeviceType) => {
    const macs = [it.macAddr, it.macAddr2].filter(
      (m): m is string => !!m && !!m.trim(),
    );
    const gateway = (it.ipAddr || '').trim();
    const viaGateway = gateway.length > 0;
    // 填了 ESP32 网关地址：只走远程链路，把唤醒包单播发给网关（固件固定监听 UDP 9），
    // 由网关在局域网内广播唤醒包内指定的 MAC；没填网关地址：才由手机在当前局域网直接广播唤醒。
    const port = viaGateway ? '9' : it.port || '9';
    try {
      for (const mac of macs) {
        NativeModule.SendWOL(
          mac,
          viaGateway ? gateway : '',
          port,
          it.passwd || '',
        );
      }
    } catch (error) {
      console.error('SendWOL failed:', error);
      Alert.alert(
        viaGateway ? '远程唤醒发送失败' : '局域网唤醒发送失败',
        error instanceof Error ? error.message : String(error),
        [{ text: '确定' }],
      );
      return;
    }
    const count = macs.length;
    Alert.alert(
      viaGateway
        ? `已向 ESP32 网关发送远程唤醒请求${
            count > 1 ? `（${count} 个 MAC）` : ''
          }：`
        : `已在局域网广播唤醒包${count > 1 ? `（${count} 个 MAC）` : ''}：`,
      buildMessage(it),
      [{ text: '确定' }],
    );
  };

  const performShutdown = async (it: DeviceType) => {
    if (!NativeSsh) {
      Alert.alert('提示', '当前平台不支持 SSH 远程关机');
      return;
    }
    setBusyId(it.id);
    try {
      const message = await NativeSsh.Shutdown(
        it.id,
        (it.ipAddr || '').trim(),
        it.ssh?.port || '22',
        it.ssh?.username || '',
        it.ssh?.authType || 'password',
        'poweroff',
      );
      Alert.alert('操作成功', message);
    } catch (error) {
      Alert.alert(
        '关机失败',
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setBusyId(null);
    }
  };

  const shutdownButton = (it: DeviceType) => {
    if (!it.ssh?.enabled) {
      Alert.alert('未启用远程关机', '请先编辑设备并开启“远程关机（SSH）”。');
      return;
    }
    if (!(it.ipAddr || '').trim()) {
      Alert.alert('提示', '该设备没有填写 IP 地址或主机名');
      return;
    }
    Alert.alert(
      '确认关机',
      `确定要关闭“${it.name || it.ipAddr || '该设备'}”吗？`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '关机',
          style: 'destructive',
          onPress: () => performShutdown(it),
        },
      ],
    );
  };

  const confirmDelete = (it: DeviceType) => {
    Alert.alert('确认删除', `确定要删除“${it.name || '该设备'}”吗？`, [
      { text: '取消', style: 'cancel' },
      { text: '删除', onPress: () => onDelete(it.id) },
    ]);
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          dragRef.current.mode = 'idle';
          dragRef.current.grantTime = Date.now();
          dragRef.current.startIndex = index;
          dragRef.current.targetIndex = -1;
          // 记录本手势起点：打开态已知为 -REVEAL_W，闭合态为 0；据此在重抓时仍可算出绝对位置。
          dragRef.current.startPan = revealed ? -REVEAL_W : 0;
        },
        onPanResponderMove: (e, gs) => {
          const ref = dragRef.current;
          const dx = gs.dx;
          const dy = gs.dy;

          if (ref.mode === 'idle') {
            const elapsed = Date.now() - ref.grantTime;
            const horizontalSwipe =
              Math.abs(dx) > 10 && Math.abs(dx) >= Math.abs(dy);
            const verticalHold =
              elapsed >= LONG_PRESS_MS && Math.abs(dx) < 12 && Math.abs(dy) > 8;
            if (horizontalSwipe) {
              ref.mode = 'swipe';
            } else if (verticalHold) {
              ref.mode = 'drag';
              onDragStateChange(true);
            }
          }

          if (ref.mode === 'swipe') {
            // 逐帧只写入绝对平移量（不做 timing），卡片真正跟随手指平滑滑动；越界部分由 clampSwipeX 做弹性阻尼。
            const x = clampSwipeX(ref.startPan + gs.dx);
            pan.setValue(x);
            // 同时按当前位移实时计算透明度并 setValue：拖动过程中按钮逐帧淡出，与卡片平移同步跟手。
            btnFade.setValue(Math.min(1, Math.max(0, (x + REVEAL_W) / REVEAL_W)));
          } else if (ref.mode === 'drag') {
            const rowHeight = getRowHeight(index) || 90;
            const deltaYUp = -dy; // moving up => positive
            let target = ref.startIndex - Math.round(deltaYUp / rowHeight);
            if (target < 0) target = 0;
            if (target > deviceCount - 1) target = deviceCount - 1;
            ref.targetIndex = target;
          }
        },
        onPanResponderRelease: (e, gs) => {
          const ref = dragRef.current;
          if (ref.mode === 'swipe') {
            // 按释放时卡片的绝对位置决定打开/闭合，并用弹簧把卡片滑到精确目标位。
            const open = ref.startPan + gs.dx <= -REVEAL_THRESHOLD;
            setRevealed(open);
            // pan / btnFade 两个 spring 在原生线程并行，translateX 与按钮透明度同浓度、平滑收尾。
            Animated.parallel([
              Animated.spring(pan, {
                toValue: open ? -REVEAL_W : 0,
                useNativeDriver: true,
                friction: open ? 10 : 18,
              }),
              Animated.spring(btnFade, {
                toValue: open ? 0 : 1,
                useNativeDriver: true,
                friction: open ? 10 : 18,
              }),
            ]).start();
          } else if (ref.mode === 'drag') {
            onDragStateChange(false);
            if (ref.targetIndex !== ref.startIndex) {
              onReorder(ref.startIndex, ref.targetIndex);
            }
          } else if (revealed) {
            setRevealed(false);
            snapTo(0, false);
          }
        },
        onPanResponderTerminate: () => {
          dragRef.current.mode = 'idle';
          onDragStateChange(false);
          if (revealed) {
            setRevealed(false);
            snapTo(0, false);
          }
        },
      }),
    [revealed, index, deviceCount],
  );

  const showWake = item.wake?.enabled ?? true;
  const showShutdown = !showWake && Boolean(item.ssh?.enabled);
  // 未填写 IP 地址时，唤醒包以广播方式发送（见 cpp/a_wake_on_lan.cpp SetIPAddr），
  // 因此设备列表中该按钮显示为“广播”而非“唤醒”。
  const noIp = !(item.ipAddr || '').trim();
  const wakeLabel = noIp ? '广播' : '唤醒';

  // btnFade：1=不透明（闭合），0=完全透明（完全左滑）；与卡片平移同步跟手。
  

  return (
    <View
      style={styles.rowOuter}
      {...responder.panHandlers}
      onLayout={onLayout}
    >
      {/* 操作层：始终位于卡片下方、靠右固定宽度。左滑时卡片整体左移露出它，无需淡入/浮层动画。 */}
      <View style={styles.actionsBehind}>
        <TouchableOpacity
          style={[styles.actionButton, styles.editActionBg]}
          onPress={() => onEdit(item)}
        >
          <Text style={styles.actionButtonText}>编辑</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.deleteActionBg]}
          onPress={() => confirmDelete(item)}
        >
          <Text style={styles.actionButtonText}>删除</Text>
        </TouchableOpacity>
      </View>
      <Animated.View
        style={[styles.cardContent, { transform: [{ translateX: pan }] }]}
      >
        <View style={styles.nameRow}>
          {/* 左滑（revealed）时仅显示设备名称，隐藏唤醒/广播/关机按钮，
              让用户在操作区看到清晰的名称而非功能按钮。 */}
          <Animated.Text
            style={[
              styles.rowText,
              {
                // inputRange 单调非递减：pan=0 为主题色，pan=-REVEAL_W 为白色。需用 Animated.Text 才能在动画帧里刷新该非原生属性。
                color: pan.interpolate({
                  inputRange: [-REVEAL_W, 0],
                  outputRange: ['#ffffff', colors.text],
                }) as unknown as TextStyle['color'],
              },
            ]}
            numberOfLines={2}
          >
            {item.name || '未命名'}
          </Animated.Text>
          {showWake && (
            <Animated.View
              pointerEvents={revealed ? 'none' : 'auto'}
              style={[styles.wakeButton, { opacity: btnFade }]}>
              <CustomButton
                title={wakeLabel}
                onPress={() => wakeButton(item)}
                buttonStyle={{ width: '100%', alignItems: 'center', justifyContent: 'center' }}
                buttonTextStyle={styles.buttonText}
              />
            </Animated.View>
          )}
          {showShutdown && (
            <Animated.View
              pointerEvents={revealed ? 'none' : 'auto'}
              style={[styles.shutdownButton, { opacity: btnFade }]}>
              <CustomButton
                title={busyId === item.id ? '…' : '关机'}
                onPress={() => shutdownButton(item)}
                buttonStyle={{ width: '100%', alignItems: 'center', justifyContent: 'center' }}
                buttonTextStyle={styles.shutdownButtonText}
                disabled={busyId !== null}
              />
            </Animated.View>
          )}
        </View>
      </Animated.View>
    </View>
  );
};
