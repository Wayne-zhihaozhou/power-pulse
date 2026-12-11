import React, { useRef, useState } from 'react';
import { FlatList, LayoutChangeEvent } from 'react-native';
import { useDeviceContext } from '../contexts/DeviceContext';
import { SwipeableDeviceRow } from './SwipeableDeviceRow';
import type { DeviceType } from '../types/device';

interface DeviceFlatListProps {
  onEdit: (device: DeviceType) => void;
}

export const DeviceFlatList = ({ onEdit }: DeviceFlatListProps) => {
  const { devices, deleteDevice, reorderDevices } = useDeviceContext();
  const [dragging, setDragging] = useState(false);
  const heightsRef = useRef<number[]>([]);

  const handleReorder = (fromIndex: number, toIndex: number) => {
    reorderDevices(fromIndex, toIndex);
  };

  const handleMeasure = (index: number) => (event: LayoutChangeEvent) => {
    heightsRef.current[index] = event.nativeEvent.layout.height;
  };

  return (
    <FlatList
      data={devices}
      style={{ flex: 1, width: '100%' }}
      renderItem={({ item, index }) => (
        <SwipeableDeviceRow
          item={item}
          index={index}
          onEdit={onEdit}
          onDelete={deleteDevice}
          onReorder={handleReorder}
          getRowHeight={i => heightsRef.current[i] || 70}
          deviceCount={devices.length}
          onDragStateChange={setDragging}
          onLayout={handleMeasure(index)}
        />
      )}
      keyExtractor={item => item.id}
      scrollEnabled={!dragging}
    />
  );
};
