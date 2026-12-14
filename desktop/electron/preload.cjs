const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("bot", {
  request: (method, path, body) => ipcRenderer.invoke("api:request", { method, path, body }),
  getSettings: () => ipcRenderer.invoke("settings:get"),
  saveSettings: (baseUrl, token) => ipcRenderer.invoke("settings:set", { baseUrl, token }),
  disconnect: () => ipcRenderer.invoke("settings:clear"),
  systemTheme: () => ipcRenderer.invoke("theme:get"),
});
