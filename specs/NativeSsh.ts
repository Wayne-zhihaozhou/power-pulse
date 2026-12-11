import { TurboModule, TurboModuleRegistry } from 'react-native';

/**
 * Native SSH helper used by the optional "remote shutdown" feature.
 *
 * Credentials (password / private key / key passphrase / sudo password) are
 * never stored in devices.json. They are passed to the native layer once and
 * kept in an AES-GCM encrypted store backed by the Android Keystore.
 */
export interface Spec extends TurboModule {
  /** Connect over SSH and run poweroff/reboot/suspend. Resolves with a status message. */
  readonly Shutdown: (
    deviceId: string,
    host: string,
    port: string,
    username: string,
    authType: string,
    action: string,
  ) => Promise<string>;

  /**
   * Persist credentials for a device. When replaceSecret is false the existing
   * secret/passphrase are kept (used when the user edits unrelated fields).
   */
  readonly SaveCredentials: (
    deviceId: string,
    secret: string,
    passphrase: string,
    sudoPassword: string,
    replaceSecret: boolean,
  ) => Promise<void>;

  readonly HasCredentials: (deviceId: string) => Promise<boolean>;

  readonly DeleteCredentials: (deviceId: string) => Promise<void>;

  /** Remove the pinned host key for a host (after a legitimate reinstall). */
  readonly ForgetHostKey: (host: string) => Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('NativeSsh');
