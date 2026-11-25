// 安全桥接层：给界面提供有限的、安全的数据接口
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('heimaAPI', {
  getCategories: () => ipcRenderer.invoke('db:getCategories'),
  getDataPath: () => ipcRenderer.invoke('db:getDataPath'),
  addExpense: (data) => ipcRenderer.invoke('db:addExpense', data),
  getTodaySummary: () => ipcRenderer.invoke('db:getTodaySummary'),
  getExpenses: (filters) => ipcRenderer.invoke('db:getExpenses', filters),
  getMonths: () => ipcRenderer.invoke('db:getMonths'),
  updateExpense: (data) => ipcRenderer.invoke('db:updateExpense', data),
  deleteExpense: (id) => ipcRenderer.invoke('db:deleteExpense', id),
  getStatsByMonth: (month) => ipcRenderer.invoke('db:getStatsByMonth', month),
  getMonthlyTotals: () => ipcRenderer.invoke('db:getMonthlyTotals'),
});
