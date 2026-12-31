import { contextBridge, ipcRenderer } from "electron";
import type { Bridge, State } from "../model";
const api: Bridge = {
  call: (op, value) => ipcRenderer.invoke("kr", op, value),
  watch(fn) {
    const listener = (_: unknown, s: State) => fn(s);
    ipcRenderer.on("state", listener);
    return () => {
      ipcRenderer.off("state", listener);
    };
  },
};
contextBridge.exposeInMainWorld("kr", api);
