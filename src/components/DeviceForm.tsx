import React, { useState, useEffect, useRef } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  View,
  Text,
  TextInput,
  Switch,
  Platform,
  Keyboard,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { DeviceType, SshConfig } from '../types/device';
import { CustomButton } from '../components/CustomButton';
import { getColors, Colors } from '../styles/base';
import { useDeviceFormStyles } from '../styles/deviceForms';
import NativeModule from '../../specs/NativeModule';
import NativeSsh from '../../specs/NativeSsh';
const errorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }
  return typeof error === 'string' ? error : '未知错误';
};
interface DeviceFormProps {
  initialDevice?: DeviceType;
  onSubmit: (device: DeviceType) => void;
  onCancel?: () => void;
  title?: string;
}
export const DeviceForm = ({
  initialDevice,
  onSubmit,
  onCancel,
  title,
}: DeviceFormProps) => {
  const [name, setName] = useState<string>(initialDevice?.name || '');
  const [macAddr, setMacAddr] = useState<string>(initialDevice?.macAddr || '');
  const [macAddrError, setMacAddrError] = useState<string | null>(null);
  const [ipAddr, setIpAddr] = useState<string>(initialDevice?.ipAddr || '');
  const [ipAddrError, setIpAddrError] = useState<string | null>(null);
  const [port, setPort] = useState<string>(initialDevice?.port || '9');
  const [passwd, setPasswd] = useState<string>(initialDevice?.passwd || '');
  const [wakeEnabled, setWakeEnabled] = useState<boolean>(
    initialDevice?.wake?.enabled ?? true,
  );
  const [sshEnabled, setSshEnabled] = useState<boolean>(
    initialDevice?.ssh?.enabled ?? false,
  );
  const [sshUsername, setSshUsername] = useState<string>(
    initialDevice?.ssh?.username ?? '',
  );
  const [sshPort, setSshPort] = useState<string>(
    initialDevice?.ssh?.port || '22',
  );
  const [sshSecret, setSshSecret] = useState<string>('');
  const [sshPassphrase, setSshPassphrase] = useState<string>('');
  const [sshSudoPassword, setSshSudoPassword] = useState<string>('');
  const [hasStoredSecret, setHasStoredSecret] = useState<boolean>(false);
  const [sshError, setSshError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollViewRef = useRef<ScrollView>(null);
  const submittingRef = useRef(false);
  const styles = useDeviceFormStyles();
  const colors: Colors = getColors();
  const canReuseStoredSecret =
    hasStoredSecret && !!initialDevice?.ssh && initialDevice.ssh.authType === 'key';
  useFocusEffect(
    React.useCallback(() => {
      scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    }, []),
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
  useEffect(() => {
    const keyboardDidShowListener = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      e => {
        setKeyboardHeight(e.endCoordinates.height);
      },
    );
    const keyboardDidHideListener = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        setKeyboardHeight(0);
      },
    );
    return () => {
      keyboardDidShowListener.remove();
      keyboardDidHideListener.remove();
    };
  }, []);
  const resetHostKey = () => {
    const host = ipAddr.trim();
    if (!host) {
      Alert.alert('提示', '请先填写 IP 地址或主机名');
      return;
    }
    const ssh = NativeSsh;
    if (!ssh) {
      Alert.alert('提示', '当前平台不支持 SSH 远程关机');
      return;
    }
    Alert.alert(
      '重置 SSH 主机指纹',
      `将删除 ${host} 的已保存指纹，下次连接会重新信任目标机。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '重置',
          style: 'destructive',
          onPress: async () => {
            try {
              await ssh.ForgetHostKey(host);
              Alert.alert('已重置', '下次连接时会重新记录主机指纹。');
            } catch (error) {
              Alert.alert('重置失败', errorMessage(error));
            }
          },
        },
      ],
    );
  };
  const handleSubmit = async () => {
    if (submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    try {
      setSshError(null);
      if (!wakeEnabled && !sshEnabled) {
        Alert.alert('提示', '请至少开启“远程唤醒”或“远程关机（SSH）”中的一项');
        return;
      }
      let validMac = true;
      if (wakeEnabled) {
        if (!macAddr.trim()) {
          setMacAddrError('请输入 MAC 地址');
          validMac = false;
        } else {
          validMac = NativeModule.ValidMac(macAddr);
          if (!validMac) {
            setMacAddrError(
              'MAC 地址格式无效，有效格式：AB-CD-EF-01-23-45、abcdef012345 或 ab:cd:ef:01:23:45',
            );
          } else {
            setMacAddrError(null);
          }
        }
      } else {
        setMacAddrError(null);
      }
      const validIp = NativeModule.ValidIp(ipAddr);
      if (ipAddr && !validIp) {
        setIpAddrError('IPv4 或 IPv6 地址无效');
      } else {
        setIpAddrError(null);
      }
      if (!validMac || (ipAddr && !validIp)) {
        return;
      }
      if (sshEnabled && !ipAddr.trim()) {
        setIpAddrError('开启远程关机时需要填写 IP 地址');
        return;
      }
      const deviceId = initialDevice?.id || Date.now().toString();
      let sshConfig: SshConfig | undefined;
      if (sshEnabled) {
        if (!NativeSsh) {
          setSshError('当前平台不支持 SSH 远程关机');
          return;
        }
        if (!sshUsername.trim()) {
          setSshError('请输入 SSH 用户名');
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
          return;
        }
        let storedSecret = false;
        if (initialDevice?.id) {
          try {
            storedSecret = await NativeSsh.HasCredentials(deviceId);
          } catch {
            storedSecret = false;
          }
        }
        const authTypeChanged =
          !!initialDevice?.ssh && initialDevice.ssh.authType !== 'key';
        const secretProvided = sshSecret.trim().length > 0;
        const replaceSecret =
          !storedSecret ||
          authTypeChanged ||
          !initialDevice?.ssh?.enabled ||
          secretProvided;
        if (replaceSecret && !secretProvided) {
          setSshError('请粘贴 SSH 私钥（或先关闭远程关机）');
          return;
        }
        setSaving(true);
        try {
          await NativeSsh.SaveCredentials(
            deviceId,
            sshSecret.trim(),
            sshPassphrase,
            sshSudoPassword,
            replaceSecret,
          );
        } catch (error) {
          setSaving(false);
          Alert.alert('保存 SSH 凭据失败', errorMessage(error));
          return;
        }
        sshConfig = {
          enabled: true,
          username: sshUsername.trim(),
          port: sshPort,
          authType: 'key',
        };
      } else if (initialDevice?.id && NativeSsh) {
        try {
          await NativeSsh.DeleteCredentials(initialDevice.id);
        } catch (error) {
          console.error('Error deleting SSH credentials:', error);
        }
      }
      setSaving(false);
      onSubmit({
        id: deviceId,
        name: name.trim() || '',
        macAddr: macAddr.trim(),
        ipAddr: ipAddr.trim() || '',
        port: port.trim() || '9',
        passwd: passwd.trim() || '',
        wake: { enabled: wakeEnabled },
        ssh: sshConfig,
      });
      setName('');
      setMacAddr('');
      setMacAddrError(null);
      setIpAddr('');
      setIpAddrError(null);
      setPort('');
      setPasswd('');
      setWakeEnabled(true);
      setSshEnabled(false);
      setSshUsername('');
      setSshPort('22');
      setSshSecret('');
      setSshPassphrase('');
      setSshSudoPassword('');
      setSshError(null);
      setHasStoredSecret(false);
    } finally {
      submittingRef.current = false;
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
        ref={scrollViewRef}
        contentContainerStyle={[
          styles.scrollContainer,
          { paddingBottom: Math.max(keyboardHeight, 20) },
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
            IP 地址
            {sshEnabled
              ? '（远程关机必填）'
              : wakeEnabled
              ? '（可选，留空则广播唤醒）'
              : '（可选）'}
          </Text>
          <TextInput
            style={[styles.input, ipAddrError && styles.errorInput]}
            placeholderTextColor={colors.placeholderText}
            value={ipAddr}
            onChangeText={handleIpAddrInput}
            maxLength={40}
            placeholder="请输入 IPv4 或 IPv6 地址"
          />
          {ipAddrError && <Text style={styles.errorText}>{ipAddrError}</Text>}
          <View style={styles.divider} />
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>远程唤醒（Wake-on-LAN）</Text>
            <Switch
              value={wakeEnabled}
              onValueChange={value => {
                setWakeEnabled(value);
                setMacAddrError(null);
              }}
              trackColor={{
                false: colors.borderColor,
                true: colors.saveOrEditButtonColor,
              }}
            />
          </View>
          {wakeEnabled ? (
            <>
              <Text style={styles.label}>MAC 地址（必填）</Text>
              <TextInput
                style={[styles.input, macAddrError && styles.errorInput]}
                placeholderTextColor={colors.placeholderText}
                value={macAddr}
                onChangeText={setMacAddr}
                maxLength={17}
                placeholder="请输入 MAC 地址"
              />
              {macAddrError && (
                <Text style={styles.errorText}>{macAddrError}</Text>
              )}
              <Text style={styles.label}>唤醒端口（选填）</Text>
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
            </>
          ) : (
            <Text style={styles.hint}>
              {sshEnabled
                ? '已关闭远程唤醒，无需填写 MAC 地址；此设备仅用于 SSH 关机。'
                : '已关闭远程唤醒；请同时开启“远程关机（SSH）”，否则设备没有可用功能。'}
            </Text>
          )}
          <View style={styles.divider} />
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>远程关机（SSH）</Text>
            <Switch
              value={sshEnabled}
              onValueChange={value => {
                setSshEnabled(value);
                setSshError(null);
              }}
              trackColor={{
                false: colors.borderColor,
                true: colors.saveOrEditButtonColor,
              }}
            />
          </View>
          {sshEnabled && (
            <>
              {sshError && <Text style={styles.errorText}>{sshError}</Text>}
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
              <Text style={styles.label}>认证方式（仅支持私钥）</Text>
              <Text style={styles.hint}>
                使用 SSH 私钥进行认证；密码认证已关闭，因其易被暴力破解。
              </Text>
              <Text style={styles.label}>SSH 私钥</Text>
              <TextInput
                style={[styles.input, styles.privateKeyInput]}
                placeholderTextColor={colors.placeholderText}
                value={sshSecret}
                onChangeText={setSshSecret}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
                placeholder={
                  canReuseStoredSecret
                    ? '已保存，留空则保持不变'
                    : '粘贴 OpenSSH 或 PEM 格式私钥'
                }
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
              {hasStoredSecret && (
                <Text style={styles.hint}>
                  已保存 SSH 凭据。私钥和 sudo 密码留空时保持原值不变；
                  编辑其他字段时无需重新输入私钥。
                </Text>
              )}
              {initialDevice && (
                <CustomButton
                  title="重置主机指纹"
                  onPress={resetHostKey}
                  buttonStyle={styles.resetHostKeyButton}
                  buttonTextStyle={styles.buttonText}
                />
              )}
            </>
          )}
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
