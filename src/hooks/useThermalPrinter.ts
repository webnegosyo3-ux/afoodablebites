import { useCallback, useEffect, useState } from 'react';
import { encodeThermalReceipt } from '../utils/thermalReceipt';

export type ThermalPrinterStatus = 'disconnected' | 'connecting' | 'connected' | 'printing';

interface BluetoothCharacteristicLike {
  properties: {
    write: boolean;
    writeWithoutResponse: boolean;
  };
  writeValue?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
}

interface BluetoothServiceLike {
  getCharacteristics(): Promise<BluetoothCharacteristicLike[]>;
}

interface BluetoothGattServerLike {
  connected: boolean;
  connect(): Promise<BluetoothGattServerLike>;
  disconnect(): void;
  getPrimaryService(service: string): Promise<BluetoothServiceLike>;
}

interface BluetoothDeviceLike {
  id: string;
  name?: string;
  gatt?: BluetoothGattServerLike | null;
  addEventListener(type: 'gattserverdisconnected', listener: () => void): void;
  removeEventListener(type: 'gattserverdisconnected', listener: () => void): void;
}

interface BluetoothNavigatorLike {
  requestDevice(options: {
    acceptAllDevices: true;
    optionalServices: string[];
  }): Promise<BluetoothDeviceLike>;
}

const PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
];

const CHUNK_SIZE = 100;
const CHUNK_DELAY_MS = 15;

const getBluetooth = (): BluetoothNavigatorLike | undefined => {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as Navigator & { bluetooth?: BluetoothNavigatorLike }).bluetooth;
};

export const isThermalPrintingSupported = (): boolean => {
  if (typeof window === 'undefined' || !window.isSecureContext) return false;
  return Boolean(getBluetooth()?.requestDevice);
};

// ── Persistent Module-Level Shared Bluetooth Connection ────────────────────────
// Keeping the connection open across components and modal toggles so staff don't
// have to re-scan and re-pair their Bluetooth printer for every single receipt!
let sharedDevice: BluetoothDeviceLike | null = null;
let sharedCharacteristic: BluetoothCharacteristicLike | null = null;
let sharedStatus: ThermalPrinterStatus = 'disconnected';
let sharedDeviceName = '';
let sharedError: string | null = null;
let isPrintingActive = false;

const listeners = new Set<() => void>();
const notifyListeners = () => {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {}
  });
};

const findWritableCharacteristic = async (
  server: BluetoothGattServerLike,
): Promise<BluetoothCharacteristicLike> => {
  for (const serviceUuid of PRINTER_SERVICES) {
    try {
      const service = await server.getPrimaryService(serviceUuid);
      const characteristics = await service.getCharacteristics();
      const characteristic = characteristics.find((item) => (
        item.properties.write || item.properties.writeWithoutResponse
      ));
      if (characteristic) return characteristic;
    } catch {
      // Try next known ESC/POS Bluetooth printer service
    }
  }

  throw new Error('Walang nakitang compatible printer service. Siguraduhing ESC/POS Bluetooth thermal printer ang gamit.');
};

const formatErrorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message) return error.message;
  return 'Hindi makakonekta sa thermal printer. Pakisubukang muli.';
};

export const useThermalPrinter = () => {
  const [, setTick] = useState(0);

  useEffect(() => {
    const handleChange = () => setTick((t) => t + 1);
    listeners.add(handleChange);
    return () => {
      listeners.delete(handleChange);
    };
  }, []);

  const resetConnection = useCallback(() => {
    sharedDevice = null;
    sharedCharacteristic = null;
    sharedDeviceName = '';
    sharedStatus = 'disconnected';
    notifyListeners();
  }, []);

  const disconnect = useCallback(() => {
    const device = sharedDevice;
    if (device?.gatt?.connected) {
      device.gatt.disconnect();
    }
    resetConnection();
  }, [resetConnection]);

  const connect = useCallback(async (): Promise<boolean> => {
    const bluetooth = getBluetooth();
    if (!bluetooth?.requestDevice) {
      sharedError = 'Web Bluetooth is not available. Buksan ito sa Google Chrome o Edge na may HTTPS (o localhost).';
      notifyListeners();
      return false;
    }

    if (sharedDevice?.gatt?.connected && sharedCharacteristic) {
      sharedStatus = 'connected';
      notifyListeners();
      return true;
    }

    sharedStatus = 'connecting';
    sharedError = null;
    notifyListeners();

    let selectedDevice: BluetoothDeviceLike | null = null;

    try {
      selectedDevice = await bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: PRINTER_SERVICES,
      });

      if (!selectedDevice.gatt) {
        throw new Error('Ang napiling Bluetooth device ay hindi sumusuporta ng printer communication.');
      }

      const onDisconnected = () => {
        if (sharedDevice?.id !== selectedDevice?.id) return;
        sharedCharacteristic = null;
        sharedDevice = null;
        sharedDeviceName = '';
        sharedStatus = 'disconnected';
        notifyListeners();
      };

      selectedDevice.addEventListener('gattserverdisconnected', onDisconnected);
      const server = await selectedDevice.gatt.connect();
      const characteristic = await findWritableCharacteristic(server);

      sharedDevice = selectedDevice;
      sharedCharacteristic = characteristic;
      sharedDeviceName = selectedDevice.name || 'Bluetooth Thermal Printer';
      sharedStatus = 'connected';
      sharedError = null;
      notifyListeners();
      return true;
    } catch (err) {
      if (selectedDevice?.gatt?.connected) {
        selectedDevice.gatt.disconnect();
      }
      resetConnection();
      const message = err instanceof DOMException && err.name === 'NotFoundError'
        ? 'Kinansela ang pagpili ng printer. I-click muli ang Connect Printer kung nais ikonekta.'
        : formatErrorMessage(err);
      sharedError = message;
      notifyListeners();
      return false;
    }
  }, [resetConnection]);

  const print = useCallback(async (receipt: string): Promise<boolean> => {
    const characteristic = sharedCharacteristic;
    if (!characteristic || !sharedDevice?.gatt?.connected) {
      sharedError = 'Ikonekta muna ang inyong Bluetooth thermal printer.';
      notifyListeners();
      return false;
    }

    if (isPrintingActive) return false;

    isPrintingActive = true;
    sharedStatus = 'printing';
    sharedError = null;
    notifyListeners();

    try {
      const bytes = encodeThermalReceipt(receipt);
      for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
        const chunk = bytes.slice(offset, offset + CHUNK_SIZE);
        if (characteristic.properties.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
          await characteristic.writeValueWithoutResponse(chunk);
        } else if (characteristic.writeValue) {
          await characteristic.writeValue(chunk);
        } else {
          throw new Error('Hindi pinapayagan ng printer na ito ang pagpapadala ng receipt data.');
        }

        if (offset + CHUNK_SIZE < bytes.length) {
          await new Promise((resolve) => setTimeout(resolve, CHUNK_DELAY_MS));
        }
      }

      sharedStatus = 'connected';
      notifyListeners();
      return true;
    } catch (err) {
      sharedStatus = sharedDevice?.gatt?.connected ? 'connected' : 'disconnected';
      sharedError = formatErrorMessage(err);
      notifyListeners();
      return false;
    } finally {
      isPrintingActive = false;
      notifyListeners();
    }
  }, []);

  const clearError = useCallback(() => {
    sharedError = null;
    notifyListeners();
  }, []);

  return {
    status: sharedStatus,
    deviceName: sharedDeviceName,
    error: sharedError,
    isConnected: sharedStatus === 'connected' || sharedStatus === 'printing',
    isBusy: sharedStatus === 'connecting' || sharedStatus === 'printing',
    connect,
    disconnect,
    print,
    clearError,
  };
};
