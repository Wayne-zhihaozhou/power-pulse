import React, { useState, useCallback } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  View,
  Text,
  TextInput,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { DeviceType } from '../types/device';
import { CustomButton } from '../components/CustomButton';
import { getColors, Colors } from '../styles/base';
import NativeModule from '../../specs/NativeModule';
import { useDeviceFormStyles } from '../styles/deviceForms';
interface WakeOnLanFormProps {
  onSubmit: (device: DeviceType) => void;
  onCancel?: () => void;
  title?: string;
  initialDevice?: DeviceType;
}
export const WakeOnLanForm = ({
  onSubmit,
  onCancel,
  title,
  initialDevice,
}: WakeOnLanFormProps) => {
  const [name, setName] = useState<string>(initialDevice?.name ?? '');
  const [macAddr, setMacAddr] = useState<string>(initialDevice?.macAddr ?? '');
  const [macAddrError, setMacAddrError] = useState<string | null>(null);
  const [macAddr2, setMacAddr2] = useState<string>(initialDevice?.macAddr2 ?? '');
  const [macAddr2Error, setMacAddr2Error] = useState<string | null>(null);
  const [ipAddr, setIpAddr] = useState<string>(initialDevice?.ipAddr ?? '');
  const [ipAddrError, setIpAddrError] = useState<string | null>(null);
  const [port, setPort] = useState<string>(initialDevice?.port ?? '9');
  const [passwd, setPasswd] = useState<string>(initialDevice?.passwd ?? '');
  const [saving, setSaving] = useState<boolean>(false);
  const styles = useDeviceFormStyles();
  const colors: Colors = getColors();
  useFocusEffect(
    useCallback(() => {
      return () => {
        if (!initialDevice) {
          setName('');
          setMacAddr('');
          setMacAddrError(null);
          setMacAddr2('');
          setMacAddr2Error(null);
          setIpAddr('');
          setIpAddrError(null);
          setPort('');
          setPasswd('');
        }
      };
    }, [initialDevice]),
  );
  const handleSubmit = async () => {
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      setMacAddrError(null);
      setIpAddrError(null);
      let validMac = true;
      if (!macAddr.trim()) {
        setMacAddrError('请输入 MAC 地址');
        validMac = false;
      } else {
        validMac = NativeModule.ValidMac(macAddr);
        if (!validMac) {
          setMacAddrError(
            'MAC 地址格式无效，有效格式：AB-CD-EF-01-23-45、abcdef012345 或 ab:cd:ef:01:23:45',
          );
        }
      }
      let validMac2 = true;
      if (macAddr2.trim()) {
        if (!NativeModule.ValidMac(macAddr2)) {
          setMacAddr2Error(
            'MAC 地址格式无效，有效格式：AB-CD-EF-01-23-45、abcdef012345 或 ab:cd:ef:01:23:45',
          );
          validMac2 = false;
        }
      }
      const validIp = NativeModule.ValidIp(ipAddr);
      if (ipAddr && !validIp) {
        setIpAddrError('IPv4 或 IPv6 地址无效');
      }
      if (!validMac || !validMac2 || (ipAddr && !validIp)) {
        return;
      }
      onSubmit({
        id: initialDevice?.id ?? Date.now().toString(),
        name: name.trim() || '',
        macAddr: macAddr.trim(),
        macAddr2: macAddr2.trim() || '',
        ipAddr: ipAddr.trim() || '',
        port: port.trim() || '9',
        passwd: passwd.trim() || '',
        wake: { enabled: true },
        ssh: initialDevice?.ssh,
      });
      setName('');
      setMacAddr('');
      setMacAddrError(null);
      setMacAddr2('');
      setMacAddr2Error(null);
      setIpAddr('');
      setIpAddrError(null);
      setPort('');
      setPasswd('');
    } finally {
      setSaving(false);
    }
  };
  const handlePortInput = (text: string) => {
    if (text === '') {
      setPort('');
      return;
    }
    if (/^\d+$/.test(text)) {
      const num = parseInt(text, 10);
      if ((text.startsWith('0') && text.length > 1) || num > 65535) {
        return;
      }
      if (num >= 1 && num <= 65535) {
        setPort(text);
      }
    }
  };
  const handleIpAddrInput = (text: string) => {
    setIpAddr(text);
    if (text.trim() === '') {
      setIpAddrError(null);
    }
  };
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
      style={styles.outerContainer}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContainer,
          { paddingBottom: 300 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={true}
      >
        <View style={styles.formContainer}>
          {title && <Text style={styles.title}>{title}</Text>}
          <Text style={styles.label}>名称（可选）</Text>
          <TextInput
            style={styles.input}
            placeholderTextColor={colors.placeholderText}
            value={name}
            onChangeText={setName}
            placeholder="请输入名称"
          />
          <Text style={styles.label}>
            ESP32 网关地址（可选，留空则局域网广播唤醒）
          </Text>
          <TextInput
            style={[styles.input, ipAddrError && styles.errorInput]}
            placeholderTextColor={colors.placeholderText}
            value={ipAddr}
            onChangeText={handleIpAddrInput}
            maxLength={40}
            placeholder="请输入 ESP32 网关的 IPv6 地址（留空则局域网广播）"
          />
          <Text style={styles.hint}>
            填写后唤醒包会经 IPv6 发送给该地址的 ESP32 网关，由网关在局域网内广播唤醒下面的
            MAC；请填写要唤醒电脑的 MAC（不是 ESP32 的 MAC）。留空则手机直接在当前局域网广播唤醒。
          </Text>
          {ipAddrError && <Text style={styles.errorText}>{ipAddrError}</Text>}
          <Text style={styles.label}>MAC 地址（必填，要唤醒的目标电脑）</Text>
          <TextInput
            style={[styles.input, macAddrError && styles.errorInput]}
            placeholderTextColor={colors.placeholderText}
            value={macAddr}
            onChangeText={setMacAddr}
            maxLength={17}
            placeholder="请输入 MAC 地址"
          />
          {macAddrError && <Text style={styles.errorText}>{macAddrError}</Text>}
          <Text style={styles.label}>第二个 MAC 地址（可选，用于同时唤醒第二台设备）</Text>
          <TextInput
            style={[styles.input, macAddr2Error && styles.errorInput]}
            placeholderTextColor={colors.placeholderText}
            value={macAddr2}
            onChangeText={setMacAddr2}
            maxLength={17}
            placeholder="请输入第二个 MAC 地址（选填）"
          />
          {macAddr2Error && <Text style={styles.errorText}>{macAddr2Error}</Text>}
          <Text style={styles.label}>
            唤醒端口（局域网广播用，默认 9；经网关时固定使用 9）
          </Text>
          <TextInput
            style={styles.input}
            inputMode={'numeric'}
            placeholderTextColor={colors.placeholderText}
            value={port}
            onChangeText={handlePortInput}
            maxLength={5}
            placeholder="默认 9"
          />
          <Text style={styles.label}>SecureON 密码（可选）</Text>
          <TextInput
            style={styles.input}
            placeholderTextColor={colors.placeholderText}
            value={passwd}
            onChangeText={setPasswd}
            placeholder="Wake-on-LAN SecureON 密码"
          />
          <View style={styles.buttonContainer}>
            <CustomButton
              title={saving ? '保存中…' : '保存'}
              onPress={handleSubmit}
              buttonStyle={styles.editButton}
              buttonTextStyle={styles.buttonText}
              disabled={saving}
            />
            {onCancel && (
              <CustomButton
                title="取消"
                onPress={onCancel}
                buttonStyle={styles.deleteButton}
                buttonTextStyle={styles.buttonText}
                disabled={saving}
              />
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
