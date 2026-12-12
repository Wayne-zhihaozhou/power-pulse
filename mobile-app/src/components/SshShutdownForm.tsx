import React, { useState, useEffect, useCallback } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  View,
  Text,
  TextInput,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { DeviceType, SshConfig } from '../types/device';
import { CustomButton } from '../components/CustomButton';
import { getColors, Colors } from '../styles/base';
import NativeModule from '../../specs/NativeModule';
import NativeSsh from '../../specs/NativeSsh';
import { useDeviceFormStyles } from '../styles/deviceForms';
const errorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }
  return typeof error === 'string' ? error : '未知错误';
};
interface SshShutdownFormProps {
  onSubmit: (device: DeviceType) => void;
  onCancel?: () => void;
  title?: string;
  initialDevice?: DeviceType;
}
export const SshShutdownForm = ({
  onSubmit,
  onCancel,
  title,
  initialDevice,
}: SshShutdownFormProps) => {
  const [name, setName] = useState<string>(initialDevice?.name ?? '');
  const [ipAddr, setIpAddr] = useState<string>(initialDevice?.ipAddr ?? '');
  const [ipAddrError, setIpAddrError] = useState<string | null>(null);
  const [sshUsername, setSshUsername] = useState<string>(
    initialDevice?.ssh?.username ?? '',
  );
  const [sshPort, setSshPort] = useState<string>(initialDevice?.ssh?.port || '22');
  const [sshSecret, setSshSecret] = useState<string>('');
  const [sshPassphrase, setSshPassphrase] = useState<string>('');
  const [sshSudoPassword, setSshSudoPassword] = useState<string>('');
  const [sshError, setSshError] = useState<string | null>(null);
  const [_hasStoredSecret, setHasStoredSecret] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const styles = useDeviceFormStyles();
  const colors: Colors = getColors();
  useFocusEffect(
    useCallback(() => {
      return () => {
        if (!initialDevice) {
          setName('');
          setIpAddr('');
          setIpAddrError(null);
          setSshUsername('');
          setSshPort('22');
          setSshSecret('');
          setSshPassphrase('');
          setSshSudoPassword('');
          setSshError(null);
        }
      };
    }, [initialDevice]),
  );
  useEffect(() => {
    let active = true;
    if (!initialDevice?.id || !NativeSsh) {
      setHasStoredSecret(false);
      return;
    }
    NativeSsh.HasCredentials(initialDevice.id)
      .then(value => {
        if (active) {
          setHasStoredSecret(value);
        }
      })
      .catch(() => {
        if (active) {
          setHasStoredSecret(false);
        }
      });
    return () => {
      active = false;
    };
  }, [initialDevice?.id]);
  const handleSubmit = async () => {
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      setSshError(null);
      setIpAddrError(null);
      if (!ipAddr.trim()) {
        setIpAddrError('开启远程关机时需要填写 IP 地址');
        setSaving(false);
        return;
      }
      if (!NativeModule.ValidIp(ipAddr)) {
        setIpAddrError('IPv4 或 IPv6 地址无效');
        setSaving(false);
        return;
      }
      if (!sshUsername.trim()) {
        setSshError('请输入 SSH 用户名');
        setSaving(false);
        return;
      }
      const sshPortNumber = Number(sshPort);
      if (
        !/^\d+$/.test(sshPort) ||
        !Number.isInteger(sshPortNumber) ||
        sshPortNumber < 1 ||
        sshPortNumber > 65535
      ) {
        setSshError('SSH 端口无效，应为 1-65535');
        setSaving(false);
        return;
      }
      if (!NativeSsh) {
        setSshError('当前平台不支持 SSH 远程关机');
        return;
      }
      const deviceId = initialDevice?.id || Date.now().toString();
      let storedSecret = false;
      if (initialDevice?.id) {
        try {
          storedSecret = await NativeSsh.HasCredentials(deviceId);
        } catch {
          storedSecret = false;
        }
      }
      const secretProvided = sshSecret.trim().length > 0;
      if (!storedSecret || secretProvided) {
        if (!secretProvided) {
          setSshError('请粘贴 SSH 私钥（或先关闭远程唤醒）');
          setSaving(false);
          return;
        }
      }
      try {
        await NativeSsh.SaveCredentials(
          deviceId,
          sshSecret.trim(),
          sshPassphrase.trim(),
          sshSudoPassword.trim(),
          !storedSecret || secretProvided,
        );
      } catch (error) {
        setSaving(false);
        Alert.alert('保存 SSH 凭据失败', errorMessage(error));
        return;
      }
      const sshConfig: SshConfig = {
        enabled: true,
        username: sshUsername.trim(),
        port: sshPort,
        authType: 'key',
      };
      onSubmit({
        id: deviceId,
        name: name.trim() || '',
        macAddr: initialDevice?.macAddr ?? '',
        macAddr2: initialDevice?.macAddr2 ?? '',
        ipAddr: ipAddr.trim(),
        port: initialDevice?.port ?? '',
        passwd: initialDevice?.passwd ?? '',
        wake: initialDevice?.wake ?? { enabled: false },
        ssh: sshConfig,
      });
      setName('');
      setIpAddr('');
      setIpAddrError(null);
      setSshUsername('');
      setSshPort('22');
      setSshSecret('');
      setSshPassphrase('');
      setSshSudoPassword('');
      setSshError(null);
    } finally {
      setSaving(false);
    }
  };
  const handleSshPortInput = (text: string) => {
    if (text === '') {
      setSshPort('');
      return;
    }
    if (/^\d+$/.test(text)) {
      const num = parseInt(text, 10);
      if ((text.startsWith('0') && text.length > 1) || num > 65535) {
        return;
      }
      if (num >= 1 && num <= 65535) {
        setSshPort(text);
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
          <Text style={styles.label}>IP 地址（远程关机必填）</Text>
          <TextInput
            style={[styles.input, ipAddrError && styles.errorInput]}
            placeholderTextColor={colors.placeholderText}
            value={ipAddr}
            onChangeText={handleIpAddrInput}
            maxLength={40}
            placeholder="请输入目标机的 IPv4 或 IPv6 地址"
          />
          {ipAddrError && <Text style={styles.errorText}>{ipAddrError}</Text>}
          <Text style={styles.label}>SSH 用户名</Text>
          <TextInput
            style={styles.input}
            placeholderTextColor={colors.placeholderText}
            value={sshUsername}
            onChangeText={setSshUsername}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="例如 root、pi 或你的用户名"
          />
          <Text style={styles.label}>SSH 端口</Text>
          <TextInput
            style={styles.input}
            inputMode={'numeric'}
            placeholderTextColor={colors.placeholderText}
            value={sshPort}
            onChangeText={handleSshPortInput}
            maxLength={5}
            placeholder="默认 22"
          />
          <Text style={styles.label}>SSH 私钥</Text>
          <TextInput
            style={[styles.input, styles.privateKeyInput]}
            placeholderTextColor={colors.placeholderText}
            value={sshSecret}
            onChangeText={setSshSecret}
            multiline
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="粘贴 OpenSSH 或 PEM 格式私钥。使用 SSH 私钥进行认证；密码认证已关闭，因其易被暴力破解。"
          />
          <Text style={styles.label}>私钥口令（可选）</Text>
          <TextInput
            style={styles.input}
            placeholderTextColor={colors.placeholderText}
            value={sshPassphrase}
            onChangeText={setSshPassphrase}
            placeholder="私钥没有口令时可留空"
          />
          <Text style={styles.label}>sudo 密码（可选）</Text>
          <TextInput
            style={styles.input}
            placeholderTextColor={colors.placeholderText}
            value={sshSudoPassword}
            onChangeText={setSshSudoPassword}
            placeholder="留空则使用 sudo -n（需配置 NOPASSWD）"
          />
          {sshError && <Text style={styles.errorText}>{sshError}</Text>}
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
