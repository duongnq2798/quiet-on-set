import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { CH, type QosBridge } from '../shared/ipc';

const subscribe = <T>(channel: string) => (cb: (value: T) => void) => {
  const handler = (_e: IpcRendererEvent, value: T) => cb(value);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
};

const bridge: QosBridge = {
  hasKey: () => ipcRenderer.invoke(CH.hasKey),
  startTake: () => ipcRenderer.invoke(CH.start),
  stopTake: () => ipcRenderer.invoke(CH.stop),
  onStatus: subscribe(CH.status),
  onSample: subscribe(CH.sample),
  onValidation: subscribe(CH.validation),
  onPreview: subscribe(CH.preview),
  onInsights: subscribe(CH.insights),
};

contextBridge.exposeInMainWorld('qos', bridge);
