// 安全桥接层：给界面提供有限的、安全的数据接口
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('heimaAPI', {
  getCategories: (type) => ipcRenderer.invoke('db:getCategories', type),
  getDataPath: () => ipcRenderer.invoke('db:getDataPath'),
  addRecord: (data) => ipcRenderer.invoke('db:addRecord', data),
  getTodaySummary: () => ipcRenderer.invoke('db:getTodaySummary'),
  getRecords: (filters) => ipcRenderer.invoke('db:getRecords', filters),
  getMonths: () => ipcRenderer.invoke('db:getMonths'),
  updateRecord: (data) => ipcRenderer.invoke('db:updateRecord', data),
  deleteRecord: (id) => ipcRenderer.invoke('db:deleteRecord', id),
  getStatsByMonth: (month) => ipcRenderer.invoke('db:getStatsByMonth', month),
  getMonthlyTotals: () => ipcRenderer.invoke('db:getMonthlyTotals'),
  addCategory: (data) => ipcRenderer.invoke('db:addCategory', data),
  addTopCategory: (data) => ipcRenderer.invoke('db:addTopCategory', data),
  renameCategory: (data) => ipcRenderer.invoke('db:renameCategory', data),
  deleteCategory: (id) => ipcRenderer.invoke('db:deleteCategory', id),
  exportCsv: () => ipcRenderer.invoke('db:exportCsv'),
  openDataFolder: () => ipcRenderer.invoke('db:openDataFolder'),
});
