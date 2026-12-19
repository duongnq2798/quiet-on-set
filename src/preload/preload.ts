// temporary; Task 10 replaces it
import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('qos', {});
