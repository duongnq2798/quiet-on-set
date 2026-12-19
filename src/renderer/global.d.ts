import type { QosBridge } from '../shared/ipc';

declare global {
  interface Window {
    qos: QosBridge;
  }
}
export {};
