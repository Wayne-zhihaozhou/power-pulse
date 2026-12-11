export type DeviceType = {
  id: string;
  name?: string;
  macAddr: string;
  macAddr2?: string;
  ipAddr?: string;
  port?: string;
  passwd?: string;
  wake?: WakeConfig;
  ssh?: SshConfig;
};
export type WakeConfig = {
  enabled: boolean;
};
export type SshAuthType = 'password' | 'key';
export type SshConfig = {
  enabled: boolean;
  username: string;
  port: string;
  authType: SshAuthType;
};
export type DeviceContextType = {
  devices: DeviceType[];
  editingDevice: DeviceType | null;
  setEditingDevice: (device: DeviceType | null) => void;
  addDevice: (device: DeviceType) => void;
  updateDevice: (id: string, updatedDevice: DeviceType) => void;
  deleteDevice: (id: string) => void;
  reorderDevices: (fromIndex: number, toIndex: number) => void;
};
