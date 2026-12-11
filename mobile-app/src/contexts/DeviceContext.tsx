import React, { createContext, useContext, useState, useEffect } from 'react';
import { Alert } from 'react-native';
import RNFS from 'react-native-fs';
import NativeSsh from '../../specs/NativeSsh';
import { DeviceType, DeviceContextType } from '../types/device';
const DeviceContext = createContext<DeviceContextType | undefined>(undefined);
export const useDeviceContext = () => {
  const context = useContext(DeviceContext);
  if (!context) {
    throw new Error('useDeviceContext must be used within a DeviceProvider');
  }
  return context;
};
const DEVICE_FILE = `${RNFS.DocumentDirectoryPath}/devices.json`;
export const DeviceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [devices, setDevices] = useState<DeviceType[]>([]);
  const [editingDevice, setEditingDevice] = useState<DeviceType | null>(null);
  useEffect(() => {
    let isMounted = true;
    const loadDevices = async () => {
      try {
        const exists = await RNFS.exists(DEVICE_FILE);
        if (exists && isMounted) {
          const data = await RNFS.readFile(DEVICE_FILE);
          setDevices(JSON.parse(data));
        }
      } catch (error) {
        console.error('Error loading devices:', error);
      }
    };
    loadDevices();
    return () => {
      isMounted = false;
    };
  }, []);
  const saveDevicesToFile = async (updatedDevices: DeviceType[]) => {
    try {
      await RNFS.writeFile(DEVICE_FILE, JSON.stringify(updatedDevices));
    } catch (error) {
      console.error('Error saving devices:', error);
    }
  };
  const addDevice = (device: DeviceType) => {
    const updatedDevices = [...devices, device];
    setDevices(updatedDevices);
    saveDevicesToFile(updatedDevices);
    Alert.alert('设备保存成功！', '', [{ text: '确定', onPress: () => {} }], {
      cancelable: false,
    });
  };
  const updateDevice = (id: string, updatedDevice: DeviceType) => {
    const updatedDevices = devices.map(device =>
      device.id === id ? updatedDevice : device,
    );
    setDevices(updatedDevices);
    saveDevicesToFile(updatedDevices);
  };
  const deleteDevice = (id: string) => {
    const updatedDevices = devices.filter(device => device.id !== id);
    setDevices(updatedDevices);
    saveDevicesToFile(updatedDevices);
    NativeSsh?.DeleteCredentials(id).catch(error =>
      console.error('Error deleting SSH credentials:', error),
    );
  };
  const reorderDevices = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= devices.length ||
      toIndex >= devices.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const updatedDevices = [...devices];
    const [moved] = updatedDevices.splice(fromIndex, 1);
    updatedDevices.splice(toIndex, 0, moved);
    setDevices(updatedDevices);
    saveDevicesToFile(updatedDevices);
  };
  return (
    <DeviceContext.Provider
      value={{
        devices,
        editingDevice,
        setEditingDevice,
        addDevice,
        updateDevice,
        deleteDevice,
        reorderDevices,
      }}
    >
      {children}
    </DeviceContext.Provider>
  );
};
