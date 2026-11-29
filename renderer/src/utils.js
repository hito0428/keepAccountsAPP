// 界面通用工具函数
// 支付方式清单来自共享文件 shared/payment-methods.cjs，与主进程用同一份（2026-11-29 用户拍板抽公共件）
import PAYMENT_METHODS from '../../shared/payment-methods.cjs';
export { PAYMENT_METHODS };

export function todayStr() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

// 去掉 Electron 报错里的技术前缀，只留下人能看懂的提示
export function cleanError(err) {
  return String(err?.message || '未知错误').replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

// 把「分」换算成人民币显示文本
export function fmtYuan(cents) {
  return '¥' + (cents / 100).toFixed(2);
}

// 2026-11-26 → 11月26日 周四
export function shortDate(dateStr) {
  const [y, m, d] = String(dateStr).split('-');
  const date = new Date(y, Number(m) - 1, Number(d));
  const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()];
  return `${Number(m)}月${Number(d)}日 ${week}`;
}
