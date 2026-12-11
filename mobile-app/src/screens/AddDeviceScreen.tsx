import React from 'react';
import { SafeAreaView } from 'react-native';
import { useDeviceContext } from '../contexts/DeviceContext';
import { WakeOnLanForm } from '../components/WakeOnLanForm';
import { dynamicBaseStyles } from '../styles/base';
import { DeviceType } from '../types/device.ts';
export const AddDeviceScreen = () => {
  const { editingDevice, setEditingDevice, addDevice, updateDevice } =
    useDeviceContext();
  const styles = dynamicBaseStyles();
  const handleSubmit = (device: DeviceType) => {
    if (editingDevice) {
      updateDevice(device.id, device);
      setEditingDevice(null);
    } else {
      addDevice(device);
    }
  };
  return (
    <SafeAreaView style={styles.container}>
      <WakeOnLanForm
        key={editingDevice?.id ?? 'add'}
        initialDevice={editingDevice ?? undefined}
        onSubmit={handleSubmit}
        title={'添加开机'}
      />
    </SafeAreaView>
  );
};
