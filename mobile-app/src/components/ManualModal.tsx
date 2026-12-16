import React, { useMemo } from 'react';
import packageJson from '../../package.json';
import {
  Modal,
  Pressable,
  ScrollView,
  View,
  Text,
  StyleSheet,
} from 'react-native';
import { fonts, getColors, Colors } from '../styles/base';

interface ManualModalProps {
  visible: boolean;
  onClose: () => void;
}

const sections = [
  {
    title: '应用简介',
    body:
      'Power Pulse 是一款在局域网（或经 ESP32 网关）对电脑执行远程开机（Wake-on-LAN）与远程关机（SSH poweroff）的工具。',
  },
  {
    title: '一、添加开机（远程唤醒）设备',
    body:
      '1. 底部切换到「添加开机」。\n2. 填写要唤醒电脑的 MAC 地址（必填）。\n3. 可选：名称、第二个 MAC、SecureON 密码。\n4. 可选：填 ESP32 网关地址——填了走远程网关，留空则局域网广播。\n5. 点「保存」。',
  },
  {
    title: '二、添加关机（SSH 远程关机）设备',
    body:
      '1. 底部切换到「添加关机」。\n2. 填写目标机 IP 地址（必填）。\n3. 填写 SSH 用户名、端口（默认 22）、私钥（粘贴 OpenSSH/PEM 格式）。\n4. 可选：私钥口令、sudo 密码。\n5. 点「保存」。',
  },
  {
    title: '三、开机 / 关机操作',
    body:
      '在「设备列表」中，卡片上的按钮即可操作：\n• 「唤醒」（未填网关时显示「广播」）→ 开机。\n• 「关机」→ 远程关机（需该设备已配置 SSH）。\n左滑卡片可「编辑 / 删除」；长按拖动可调整顺序。',
  },
  {
    title: '四、网关说明（重要）',
    body:
      '• 填了 ESP32 网关地址：唤醒包经 IPv6 单播发给网关，由它在局域网内广播目标 MAC，可实现跨网段远程开机。\n• 留空网关：手机在当前局域网内直接广播唤醒包，仅同一局域网有效。要唤醒的是电脑的 MAC，不是网关的 MAC。',
  },
];

const useManualModalStyles = () => {
  const colors: Colors = getColors();
  return useMemo(
    () =>
      StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center' as const,
      alignItems: 'center' as const,
    },
    content: {
      flex: 0.85,
      width: '90%',
      maxHeight: '88%',
      borderRadius: 10,
      padding: 16,
      backgroundColor: colors.background,
    },
    header: {
      marginBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderColor,
      paddingBottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    headerTitles: {
      flex: 1,
      paddingRight: 8,
    },
    closeButton: {
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    closeButtonText: {
      fontSize: fonts.largeFontSize,
      color: colors.secondary,
      lineHeight: fonts.largeFontSize + 4,
    },
    title: {
      fontSize: fonts.largeFontSize,
      fontWeight: 'bold',
      color: colors.secondary,
    },
    subtitle: {
      fontSize: fonts.smallFontSize,
      color: colors.placeholderText,
      marginTop: 4,
    },
    sectionTitle: {
      fontSize: fonts.mediumFontSize,
      fontWeight: 'bold',
      color: colors.primary,
      marginTop: 12,
      marginBottom: 4,
    },
    body: {
      fontSize: fonts.smallFontSize,
      lineHeight: 20,
      color: colors.text,
      textAlign: 'justify',
    },
    aboutTitle: {
      fontSize: fonts.mediumFontSize,
      fontWeight: 'bold',
      color: colors.primary,
      marginTop: 16,
      marginBottom: 4,
    },
    aboutText: {
      fontSize: fonts.smallFontSize,
      color: colors.text,
    },
        }),
    []
  );
};

export const ManualModal = ({ visible, onClose }: ManualModalProps) => {
  const styles = useManualModalStyles();
  const { version } = packageJson;
  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      {/* 遮罩与内容都用普通 View，避免 Pressable 拦截/协商触摸事件导致
          ScrollView 滚动卡顿、丢手势（原实现两层 Pressable 嵌套 ScrollView） */}
      <View style={styles.overlay}>
        <View style={styles.content}>
          <View style={styles.header}>
            <View style={styles.headerTitles}>
              <Text style={styles.title}>Power Pulse 使用说明书</Text>
              <Text style={styles.subtitle}>远程开机 / 关机操作指南</Text>
            </View>
            <Pressable
              style={styles.closeButton}
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="关闭说明书"
            >
              <Text style={styles.closeButtonText}>✕</Text>
            </Pressable>
          </View>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: 16 }}
            showsVerticalScrollIndicator={true}
            decelerationRate="fast"
          >
            {sections.map((s, i) => (
              <React.Fragment key={i}>
                <Text style={styles.sectionTitle}>{s.title}</Text>
                <Text style={styles.body}>{s.body}</Text>
              </React.Fragment>
            ))}
            <Text style={styles.aboutTitle}>关于本应用</Text>
            <Text style={styles.aboutText}>版本：{version}</Text>
            <Text style={styles.aboutText}>许可证：GPLv3</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

export default ManualModal;
