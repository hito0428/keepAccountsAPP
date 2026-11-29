// app-logic.js —— 记账APP 的核心校验与计算逻辑（纯函数，不依赖界面和数据库）
// 2026-11-29 从 main.js 拆分出来：主进程与单元测试共用（用户拍板：测试框架 Vitest）

// 记录类型：expense=支出，income=收入
const RECORD_TYPES = ['expense', 'income'];

// 支付方式清单：来自共享文件 shared/payment-methods.cjs（2026-11-29 用户拍板抽公共件，两处共用只改一处）
const PAYMENT_METHODS = require('./shared/payment-methods.cjs');

// 今天的日期，格式 YYYY-MM-DD
function localDateStr(d = new Date()) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

// —— 校验函数 ——

// 记录类型是否合法
function isValidRecordType(type) {
  return RECORD_TYPES.includes(type);
}

// 金额（单位：分）是否合法：必须是正整数
function isValidAmountCents(amountCents) {
  return Number.isInteger(amountCents) && amountCents > 0;
}

// 日期格式是否合法：YYYY-MM-DD
function isValidDateStr(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(date));
}

// 月份格式是否合法：YYYY-MM
function isValidMonthStr(month) {
  return /^\d{4}-\d{2}$/.test(String(month));
}

// 支付方式是否在清单里
function isValidPaymentMethod(paymentMethod) {
  return PAYMENT_METHODS.includes(paymentMethod);
}

// 分类名称是否合法：去掉首尾空格后 1-20 个字符
function isValidCategoryName(name) {
  const n = String(name ?? '').trim();
  return n.length >= 1 && n.length <= 20;
}

// —— 统计计算 ——

// 某个月用于计算日均的天数：当月按「已过天数」算，历史月份按该月总天数算
function daysInMonth(month, now = new Date()) {
  const [y, m] = String(month).split('-').map(Number);
  const isCurrentMonth = now.getFullYear() === y && now.getMonth() + 1 === m;
  return isCurrentMonth ? now.getDate() : new Date(y, m, 0).getDate();
}

// 日均支出（分）
function calcAvgDaily(totalCents, days) {
  return totalCents / days;
}

// 近 12 个月份列表（含本月，倒序到最早），格式 YYYY-MM
function buildLast12Months(now = new Date()) {
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}

// 把数据库查出的月度汇总按月份列表对齐，没有记录的月份补 0（保证趋势图连续）
function mergeMonthlyTotals(months, rowsByMonth) {
  return months.map((m) => {
    const r = rowsByMonth[m];
    return {
      month: m,
      expenseTotalCents: r?.exp || 0,
      incomeTotalCents: r?.inc || 0,
      count: r?.c || 0,
    };
  });
}

// —— 格式化 ——

// CSV 单元格转义：含逗号/引号/换行时加引号包裹，引号翻倍
function escapeCsv(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

// 分 → 元字符串（两位小数），如 1250 → '12.50'
function formatCentsToYuan(cents) {
  return (cents / 100).toFixed(2);
}

module.exports = {
  RECORD_TYPES,
  PAYMENT_METHODS,
  localDateStr,
  isValidRecordType,
  isValidAmountCents,
  isValidDateStr,
  isValidMonthStr,
  isValidPaymentMethod,
  isValidCategoryName,
  daysInMonth,
  calcAvgDaily,
  buildLast12Months,
  mergeMonthlyTotals,
  escapeCsv,
  formatCentsToYuan,
};
