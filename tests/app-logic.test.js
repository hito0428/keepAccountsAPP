// tests/app-logic.test.js —— 记账APP 核心逻辑的单元测试（Vitest）
// 2026-11-29 首批测试：覆盖校验、统计、格式化三大类逻辑

import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const logic = require('../app-logic.js');

// —— 校验函数 ——

describe('金额校验 isValidAmountCents', () => {
  it('正整数金额可以通过', () => {
    expect(logic.isValidAmountCents(1250)).toBe(true); // 12.50 元
    expect(logic.isValidAmountCents(1)).toBe(true); // 1 分
  });
  it('非法金额要被拦下', () => {
    expect(logic.isValidAmountCents(0)).toBe(false); // 0 分
    expect(logic.isValidAmountCents(-5)).toBe(false); // 负数
    expect(logic.isValidAmountCents(12.5)).toBe(false); // 小数
    expect(logic.isValidAmountCents('1250')).toBe(false); // 字符串
    expect(logic.isValidAmountCents(null)).toBe(false); // 空值
  });
});

describe('类型校验 isValidRecordType', () => {
  it('expense 和 income 是合法类型', () => {
    expect(logic.isValidRecordType('expense')).toBe(true);
    expect(logic.isValidRecordType('income')).toBe(true);
  });
  it('其他类型要被拦下', () => {
    expect(logic.isValidRecordType('xxx')).toBe(false);
    expect(logic.isValidRecordType(undefined)).toBe(false);
  });
});

describe('日期校验 isValidDateStr', () => {
  it('YYYY-MM-DD 格式可以通过', () => {
    expect(logic.isValidDateStr('2026-11-29')).toBe(true);
  });
  it('格式不对要被拦下', () => {
    expect(logic.isValidDateStr('2026/11/29')).toBe(false);
    expect(logic.isValidDateStr('2026-1-1')).toBe(false);
    expect(logic.isValidDateStr('')).toBe(false);
  });
});

describe('月份校验 isValidMonthStr', () => {
  it('YYYY-MM 格式可以通过', () => {
    expect(logic.isValidMonthStr('2026-11')).toBe(true);
  });
  it('格式不对要被拦下', () => {
    expect(logic.isValidMonthStr('2026-1')).toBe(false);
    expect(logic.isValidMonthStr('abc')).toBe(false);
  });
});

describe('支付方式校验 isValidPaymentMethod', () => {
  it('清单里的支付方式可以通过', () => {
    expect(logic.isValidPaymentMethod('微信')).toBe(true);
    expect(logic.isValidPaymentMethod('现金')).toBe(true);
    expect(logic.isValidPaymentMethod('银行卡')).toBe(true);
  });
  it('清单外的要被拦下', () => {
    expect(logic.isValidPaymentMethod('美元')).toBe(false);
    expect(logic.isValidPaymentMethod('')).toBe(false);
  });
});

describe('分类名称校验 isValidCategoryName', () => {
  it('1-20 个字符的名称可以通过（首尾空格忽略）', () => {
    expect(logic.isValidCategoryName('交通')).toBe(true);
    expect(logic.isValidCategoryName('  交通  ')).toBe(true);
    expect(logic.isValidCategoryName('a'.repeat(20))).toBe(true);
  });
  it('空名称或超过 20 字符要被拦下', () => {
    expect(logic.isValidCategoryName('')).toBe(false);
    expect(logic.isValidCategoryName('   ')).toBe(false);
    expect(logic.isValidCategoryName('a'.repeat(21))).toBe(false);
    expect(logic.isValidCategoryName(null)).toBe(false);
  });
});

// —— 统计计算 ——

describe('当月天数 daysInMonth', () => {
  it('历史月份按该月总天数算（含闰年2月）', () => {
    const now = new Date(2026, 5, 15); // 参照日期：2026年6月15日
    expect(logic.daysInMonth('2026-02', now)).toBe(28);
    expect(logic.daysInMonth('2024-02', now)).toBe(29); // 闰年
    expect(logic.daysInMonth('2026-11', now)).toBe(30);
    expect(logic.daysInMonth('2026-12', now)).toBe(31);
  });
  it('当月按已过天数算', () => {
    expect(logic.daysInMonth('2026-11', new Date(2026, 10, 15))).toBe(15);
  });
});

describe('日均支出 calcAvgDaily', () => {
  it('总支出除以天数', () => {
    expect(logic.calcAvgDaily(1000, 5)).toBe(200);
    expect(logic.calcAvgDaily(0, 5)).toBe(0);
  });
});

describe('近12个月列表 buildLast12Months', () => {
  it('以当月结尾、共 12 个、从早到晚排列', () => {
    const months = logic.buildLast12Months(new Date(2026, 0, 15)); // 2026年1月
    expect(months).toHaveLength(12);
    expect(months[0]).toBe('2025-02');
    expect(months[11]).toBe('2026-01');
  });
});

describe('月度汇总补零 mergeMonthlyTotals', () => {
  it('有记录的月份用真实数据，没记录的补 0', () => {
    const result = logic.mergeMonthlyTotals(['2026-10', '2026-11'], {
      '2026-10': { exp: 1000, inc: 2000, c: 3 },
    });
    expect(result[0]).toEqual({
      month: '2026-10',
      expenseTotalCents: 1000,
      incomeTotalCents: 2000,
      count: 3,
    });
    expect(result[1]).toEqual({
      month: '2026-11',
      expenseTotalCents: 0,
      incomeTotalCents: 0,
      count: 0,
    });
  });
});

// —— 格式化 ——

describe('CSV 转义 escapeCsv', () => {
  it('普通文字原样输出', () => {
    expect(logic.escapeCsv('午餐')).toBe('午餐');
    expect(logic.escapeCsv(0)).toBe('0');
  });
  it('含逗号、引号、换行时加引号包裹', () => {
    expect(logic.escapeCsv('午餐,晚餐')).toBe('"午餐,晚餐"');
    expect(logic.escapeCsv('他说"好"')).toBe('"他说""好"""');
    expect(logic.escapeCsv('第一行\n第二行')).toBe('"第一行\n第二行"');
  });
  it('空值输出空字符串', () => {
    expect(logic.escapeCsv(null)).toBe('');
    expect(logic.escapeCsv(undefined)).toBe('');
  });
});

describe('分转元 formatCentsToYuan', () => {
  it('整数金额', () => {
    expect(logic.formatCentsToYuan(1250)).toBe('12.50');
    expect(logic.formatCentsToYuan(12345)).toBe('123.45');
  });
  it('不足一元补零', () => {
    expect(logic.formatCentsToYuan(5)).toBe('0.05');
    expect(logic.formatCentsToYuan(0)).toBe('0.00');
  });
});

describe('今天日期 localDateStr', () => {
  it('输出 YYYY-MM-DD 格式', () => {
    expect(logic.localDateStr(new Date(2026, 10, 29))).toBe('2026-11-29');
  });
});
