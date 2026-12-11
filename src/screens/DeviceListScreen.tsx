import React from 'react';
import { SafeAreaView, Text } from 'react-native';
import { NavigationProp, ParamListBase } from '@react-navigation/native';
import { DeviceType } from '../types/device.ts';
import { useDeviceContext } from '../contexts/DeviceContext';
import { DeviceFlatList } from '../components/DeviceFlatList';
import { dynamicBaseStyles } from '../styles/base';
export const DeviceListScreen = ({
  navigation,
}: {
  navigation: NavigationProp<ParamListBase>;
}) => {
  const { devices, setEditingDevice } = useDeviceContext();
  const styles = dynamicBaseStyles();
  const handleEdit = (device: DeviceType) => {
    setEditingDevice(device);
    navigation.navigate(device.wake?.enabled ?? true ? 'AddDevice' : 'AddShutdown');
  };
  return (
    <SafeAreaView style={styles.container}>
      {devices.length === 0 ? (
        <Text style={[styles.text, { fontSize: 24, fontWeight: 'bold' }]}>
          暂无已保存设备
        </Text>
      ) : (
        <DeviceFlatList onEdit={handleEdit} />
      )}
    </SafeAreaView>
  );
};
