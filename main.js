// 主进程：负责创建窗口、管理数据库
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

// 应用显示名称：记账APP（2026-11-27 用户拍板由「黑马记账」更名）
app.setName('记账APP');
// 数据仍放在原「黑马记账」目录（2026-11-27 用户拍板：仓库地址不动，老账无缝衔接）
app.setPath('userData', path.join(app.getPath('appData'), '黑马记账'));

let db = null;
let dbPath = '';

// 内置支出分类（与产品文档第四章一致）
const BUILTIN_EXPENSE_CATEGORIES = [
  { name: '餐饮', children: ['早餐', '午餐', '晚餐', '夜宵', '零食饮料', '咖啡奶茶', '外卖', '聚餐'] },
  { name: '交通出行', children: ['公交地铁', '打车', '火车高铁', '飞机', '加油充电', '停车', '共享单车'] },
  { name: '购物', children: ['服饰鞋包', '数码家电', '美妆护肤', '日用百货', '图书文具', '宠物用品', '烟酒'] },
  { name: '居住', children: ['房租房贷', '水电燃气', '物业费', '宽带话费', '家居用品', '维修装修'] },
  { name: '娱乐休闲', children: ['电影演出', '游戏', '运动健身', '旅游度假', '酒吧KTV', '影音会员'] },
  { name: '医疗健康', children: ['门诊买药', '体检保健', '牙科眼科', '住院医疗'] },
  { name: '学习教育', children: ['学费培训', '书籍课程', '考试报名', '学习用品'] },
  { name: '人情往来', children: ['红包礼金', '请客送礼', '孝敬父母', '慈善捐款'] },
  { name: '金融保险', children: ['保险保费', '贷款还款', '手续费利息'] },
  { name: '其他', children: ['其他杂项'] },
];

// 内置收入分类（2026-11-26 用户拍板新增）
const BUILTIN_INCOME_CATEGORIES = [
  { name: '工资收入', children: ['工资', '奖金', '补贴报销'] },
  { name: '兼职收入', children: ['兼职劳务', '稿费版权', '咨询服务'] },
  { name: '理财收入', children: ['利息', '基金股票', '房租收入'] },
  { name: '红包收入', children: ['红包礼金', '人情回礼'] },
  { name: '其他收入', children: ['其他杂项'] },
];

const RECORD_TYPES = ['expense', 'income'];

// 首次启动（或升级后）写入某类型的分类体系
function seedCategories(type, list) {
  const { c } = db.prepare('SELECT COUNT(*) AS c FROM categories WHERE type = ?').get(type);
  if (c > 0) return;
  const insert = db.prepare(
    'INSERT INTO categories (parent_id, name, sort_order, type, is_builtin) VALUES (?, ?, ?, ?, 1)'
  );
  list.forEach((cat, i) => {
    const { lastInsertRowid } = insert.run(null, cat.name, i, type);
    cat.children.forEach((child, j) => insert.run(lastInsertRowid, child, j, type));
  });
  console.log(
    `[记账APP] 首次写入${type === 'income' ? '收入' : '支出'}分类：${list.length} 个一级分类`
  );
}

function initDatabase() {
  dbPath = path.join(app.getPath('userData'), 'heima.db');
  db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_id INTEGER,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_builtin INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount_cents INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      payment_method TEXT NOT NULL DEFAULT '微信',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);

  // 版本迁移：老账本升级时补上「类型」列（支出/收入），老记录默认全部算支出
  const expCols = db.prepare('PRAGMA table_info(expenses)').all().map((c) => c.name);
  if (!expCols.includes('type')) {
    db.exec("ALTER TABLE expenses ADD COLUMN type TEXT NOT NULL DEFAULT 'expense'");
  }
  const catCols = db.prepare('PRAGMA table_info(categories)').all().map((c) => c.name);
  if (!catCols.includes('type')) {
    db.exec("ALTER TABLE categories ADD COLUMN type TEXT NOT NULL DEFAULT 'expense'");
  }
  // 版本迁移：预置分类打上「出厂标签」（is_builtin=1），老账本升级时按内置清单补标记
  if (!catCols.includes('is_builtin')) {
    db.exec('ALTER TABLE categories ADD COLUMN is_builtin INTEGER NOT NULL DEFAULT 0');
    const markBuiltin = (type, list) => {
      for (const cat of list) {
        const top = db
          .prepare('SELECT id FROM categories WHERE parent_id IS NULL AND name = ? AND type = ?')
          .get(cat.name, type);
        if (!top) continue;
        db.prepare('UPDATE categories SET is_builtin = 1 WHERE id = ?').run(top.id);
        const upd = db.prepare('UPDATE categories SET is_builtin = 1 WHERE parent_id = ? AND name = ?');
        for (const child of cat.children) upd.run(top.id, child);
      }
    };
    markBuiltin('expense', BUILTIN_EXPENSE_CATEGORIES);
    markBuiltin('income', BUILTIN_INCOME_CATEGORIES);
  }

  seedCategories('expense', BUILTIN_EXPENSE_CATEGORIES);
  seedCategories('income', BUILTIN_INCOME_CATEGORIES);
  console.log(`[记账APP] 数据库就绪：${dbPath}`);
}

// 今天的日期，格式 YYYY-MM-DD
function localDateStr(d = new Date()) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const PAYMENT_METHODS = ['现金', '微信', '支付宝', '银行卡', '其他'];

// 界面通过这里的「窗口」与数据库交互
function registerIpcHandlers() {
  // 记一笔 / 改一笔共用：校验数据（含收支类型），通过则返回整理好的字段
  function validateRecord(data) {
    const { type, amountCents, categoryId, date, note = '', paymentMethod } = data || {};
    if (!RECORD_TYPES.includes(type)) throw new Error('记录类型不正确');
    if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error('金额不正确');
    const cat = db.prepare('SELECT id, parent_id, type FROM categories WHERE id = ?').get(categoryId);
    if (!cat || cat.parent_id === null) throw new Error('请选择二级分类');
    if (cat.type !== type) throw new Error('分类与记录类型不匹配');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new Error('日期格式不正确');
    if (!PAYMENT_METHODS.includes(paymentMethod)) throw new Error('支付方式不正确');
    return { type, amountCents, categoryId, date: String(date), note: String(note), paymentMethod };
  }

  // 分类列表（含收支类型；不传 type 返回全部）
  ipcMain.handle('db:getCategories', (_event, type) => {
    const base = 'SELECT id, parent_id, name, sort_order, type, is_builtin FROM categories';
    if (RECORD_TYPES.includes(type)) {
      return db.prepare(`${base} WHERE type = ? ORDER BY sort_order, id`).all(type);
    }
    return db.prepare(`${base} ORDER BY sort_order, id`).all();
  });
  ipcMain.handle('db:getDataPath', () => dbPath);

  // 记一笔：保存一条支出或收入记录
  ipcMain.handle('db:addRecord', (_event, data) => {
    const v = validateRecord(data);
    const { lastInsertRowid } = db
      .prepare(
        'INSERT INTO expenses (amount_cents, category_id, date, note, payment_method, type) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(v.amountCents, v.categoryId, v.date, v.note, v.paymentMethod, v.type);
    return { ok: true, id: Number(lastInsertRowid) };
  });

  // 改一笔：更新一条记录（可改类型）
  ipcMain.handle('db:updateRecord', (_event, data) => {
    const id = data?.id;
    const v = validateRecord(data);
    const r = db
      .prepare(
        "UPDATE expenses SET amount_cents = ?, category_id = ?, date = ?, note = ?, payment_method = ?, type = ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
      )
      .run(v.amountCents, v.categoryId, v.date, v.note, v.paymentMethod, v.type, id);
    if (r.changes === 0) throw new Error('记录不存在');
    return { ok: true };
  });

  // 删一笔
  ipcMain.handle('db:deleteRecord', (_event, id) => {
    const r = db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
    if (r.changes === 0) throw new Error('记录不存在');
    return { ok: true };
  });

  // 账单列表：支持按类型、月份、分类（大类或小类）、关键字筛选，按日期倒序
  ipcMain.handle('db:getRecords', (_event, filters = {}) => {
    const { month, categoryId, keyword, type } = filters;
    let sql = `
      SELECT e.*, c.name AS sub_name, p.name AS top_name, p.id AS top_id
      FROM expenses e
      JOIN categories c ON c.id = e.category_id
      LEFT JOIN categories p ON p.id = c.parent_id
    `;
    const conds = [];
    const params = [];
    if (RECORD_TYPES.includes(type)) {
      conds.push('e.type = ?');
      params.push(type);
    }
    if (month && /^\d{4}-\d{2}$/.test(String(month))) {
      conds.push('e.date LIKE ?');
      params.push(`${month}%`);
    }
    if (categoryId) {
      const cat = db.prepare('SELECT parent_id FROM categories WHERE id = ?').get(categoryId);
      if (cat) {
        if (cat.parent_id === null) {
          const subs = db
            .prepare('SELECT id FROM categories WHERE parent_id = ?')
            .all(categoryId)
            .map((r) => r.id);
          if (subs.length) {
            conds.push(`e.category_id IN (${subs.map(() => '?').join(',')})`);
            params.push(...subs);
          } else {
            conds.push('1 = 0');
          }
        } else {
          conds.push('e.category_id = ?');
          params.push(categoryId);
        }
      }
    }
    if (keyword) {
      conds.push(
        '(e.note LIKE ? OR c.name LIKE ? OR p.name LIKE ? OR CAST(ROUND(e.amount_cents / 100.0, 2) AS TEXT) LIKE ?)'
      );
      const kw = `%${keyword}%`;
      params.push(kw, kw, kw, kw);
    }
    if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
    sql += ' ORDER BY e.date DESC, e.id DESC LIMIT 500';
    return db.prepare(sql).all(...params);
  });

  // 有记录的月份列表（倒序），供「按月筛选」下拉框使用
  ipcMain.handle('db:getMonths', () =>
    db
      .prepare('SELECT DISTINCT substr(date, 1, 7) AS m FROM expenses ORDER BY m DESC')
      .all()
      .map((r) => r.m)
  );

  // 统计：某个月的支出总额、收入总额、结余、笔数、日均 + 各大类支出占比
  ipcMain.handle('db:getStatsByMonth', (_event, month) => {
    const m = String(month || '');
    if (!/^\d{4}-\d{2}$/.test(m)) throw new Error('月份格式不正确');
    const row = db
      .prepare(
        `SELECT
           COUNT(CASE WHEN type = 'expense' THEN 1 END) AS c,
           COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents ELSE 0 END), 0) AS expTotal,
           COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents ELSE 0 END), 0) AS incTotal
         FROM expenses WHERE date LIKE ?`
      )
      .get(`${m}%`);
    const byTop = db
      .prepare(
        `SELECT p.name AS name, SUM(e.amount_cents) AS totalCents
         FROM expenses e
         JOIN categories c ON c.id = e.category_id
         JOIN categories p ON p.id = c.parent_id
         WHERE e.date LIKE ? AND e.type = 'expense'
         GROUP BY p.id
         ORDER BY totalCents DESC`
      )
      .all(`${m}%`);
    // 日均支出：当月按「已过天数」算，历史月份按该月总天数算
    const [y, mm] = m.split('-').map(Number);
    const now = new Date();
    const isCurrentMonth = now.getFullYear() === y && now.getMonth() + 1 === mm;
    const days = isCurrentMonth ? now.getDate() : new Date(y, mm, 0).getDate();
    return {
      month: m,
      count: row.c,
      expenseTotalCents: row.expTotal,
      incomeTotalCents: row.incTotal,
      balanceCents: row.incTotal - row.expTotal,
      avgDailyCents: row.expTotal / days,
      byTop,
    };
  });

  // 统计：近 12 个月每月收入与支出（没有记录的月份补 0，保证趋势图连续）
  ipcMain.handle('db:getMonthlyTotals', () => {
    const months = [];
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const rows = db
      .prepare(
        `SELECT substr(date, 1, 7) AS m,
           COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents ELSE 0 END), 0) AS exp,
           COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents ELSE 0 END), 0) AS inc,
           COUNT(*) AS c
         FROM expenses GROUP BY substr(date, 1, 7)`
      )
      .all();
    const map = Object.fromEntries(rows.map((r) => [r.m, r]));
    return months.map((m) => ({
      month: m,
      expenseTotalCents: map[m]?.exp || 0,
      incomeTotalCents: map[m]?.inc || 0,
      count: map[m]?.c || 0,
    }));
  });

  // 今天已记的支出/收入笔数和总额（金额以「分」为单位返回，界面再换算成元）
  ipcMain.handle('db:getTodaySummary', () => {
    const row = db
      .prepare(
        `SELECT
           COUNT(CASE WHEN type = 'expense' THEN 1 END) AS c,
           COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents ELSE 0 END), 0) AS total,
           COUNT(CASE WHEN type = 'income' THEN 1 END) AS ic,
           COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents ELSE 0 END), 0) AS itotal
         FROM expenses WHERE date = ?`
      )
      .get(localDateStr());
    return { count: row.c, totalCents: row.total, incomeCount: row.ic, incomeTotalCents: row.itotal };
  });

  // 分类管理：新增二级小类（类型跟随所属一级大类）
  ipcMain.handle('db:addCategory', (_event, { name, parentId }) => {
    const n = String(name || '').trim();
    if (!n || n.length > 20) throw new Error('分类名称需为 1-20 个字符');
    const parent = db
      .prepare('SELECT id, type FROM categories WHERE id = ? AND parent_id IS NULL')
      .get(parentId);
    if (!parent) throw new Error('一级大类不存在');
    const dup = db.prepare('SELECT id FROM categories WHERE parent_id = ? AND name = ?').get(parentId, n);
    if (dup) throw new Error('该大类下已有同名小类');
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM categories WHERE parent_id = ?')
      .get(parentId);
    const { lastInsertRowid } = db
      .prepare('INSERT INTO categories (parent_id, name, sort_order, type, is_builtin) VALUES (?, ?, ?, ?, 0)')
      .run(parentId, n, maxRow.m + 1, parent.type);
    return { ok: true, id: Number(lastInsertRowid) };
  });

  // 分类管理：新增一级大类（用户自建）
  ipcMain.handle('db:addTopCategory', (_event, { name, type }) => {
    const n = String(name || '').trim();
    if (!n || n.length > 20) throw new Error('分类名称需为 1-20 个字符');
    if (!RECORD_TYPES.includes(type)) throw new Error('分类类型不正确');
    const dup = db
      .prepare('SELECT id FROM categories WHERE parent_id IS NULL AND type = ? AND name = ?')
      .get(type, n);
    if (dup) throw new Error('该类型下已有同名大类');
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM categories WHERE parent_id IS NULL AND type = ?')
      .get(type);
    const { lastInsertRowid } = db
      .prepare('INSERT INTO categories (parent_id, name, sort_order, type, is_builtin) VALUES (NULL, ?, ?, ?, 0)')
      .run(n, maxRow.m + 1, type);
    return { ok: true, id: Number(lastInsertRowid) };
  });

  // 分类管理：改名
  ipcMain.handle('db:renameCategory', (_event, { id, name }) => {
    const n = String(name || '').trim();
    if (!n || n.length > 20) throw new Error('分类名称需为 1-20 个字符');
    const cat = db.prepare('SELECT is_builtin FROM categories WHERE id = ?').get(id);
    if (!cat) throw new Error('分类不存在');
    if (cat.is_builtin) throw new Error('预置分类不能改名，只能改自己添加的分类');
    db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(n, id);
    return { ok: true };
  });

  // 分类管理：删除二级小类（已有记录的分类不允许删除）
  ipcMain.handle('db:deleteCategory', (_event, id) => {
    const cat = db.prepare('SELECT id, parent_id, is_builtin FROM categories WHERE id = ?').get(id);
    if (!cat) throw new Error('分类不存在');
    if (cat.is_builtin) throw new Error('预置分类不能删除，只能删除自己添加的分类');
    if (cat.parent_id === null) {
      const subs = db.prepare('SELECT COUNT(*) AS c FROM categories WHERE parent_id = ?').get(id).c;
      if (subs > 0) throw new Error('该大类下还有小类，请先删除小类');
    } else {
      const used = db.prepare('SELECT COUNT(*) AS c FROM expenses WHERE category_id = ?').get(id).c;
      if (used > 0) throw new Error(`该分类下已有 ${used} 笔记录，不能删除`);
    }
    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    return { ok: true };
  });

  // 导出 CSV 备份：弹出保存对话框让用户选位置
  ipcMain.handle('db:exportCsv', async () => {
    const rows = db
      .prepare(
        `SELECT e.date, e.type, p.name AS top_name, c.name AS sub_name, e.amount_cents, e.payment_method, e.note, e.created_at, e.updated_at
         FROM expenses e
         JOIN categories c ON c.id = e.category_id
         LEFT JOIN categories p ON p.id = c.parent_id
         ORDER BY e.date DESC, e.id DESC`
      )
      .all();
    if (rows.length === 0) return { saved: false, reason: 'empty' };
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: '导出账本备份',
      defaultPath: `记账APP备份-${localDateStr()}.csv`,
      filters: [{ name: 'CSV 文件', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return { saved: false, reason: 'canceled' };
    const esc = (v) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [
      ['日期', '类型', '一级分类', '二级分类', '金额(元)', '支付方式', '备注', '创建时间', '修改时间'].join(','),
    ];
    for (const r of rows) {
      lines.push(
        [
          r.date,
          r.type === 'income' ? '收入' : '支出',
          esc(r.top_name),
          esc(r.sub_name),
          (r.amount_cents / 100).toFixed(2),
          esc(r.payment_method),
          esc(r.note),
          esc(r.created_at),
          esc(r.updated_at),
        ].join(',')
      );
    }
    // 开头加 BOM 标记，让 Excel/WPS 正确识别中文
    fs.writeFileSync(filePath, '﻿' + lines.join('\r\n'), 'utf8');
    return { saved: true, filePath, count: rows.length };
  });

  // 在资源管理器中显示数据文件
  ipcMain.handle('db:openDataFolder', () => {
    shell.showItemInFolder(dbPath);
    return { ok: true };
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    title: '记账APP',
    autoHideMenuBar: true,
    backgroundColor: '#f5f7fa',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  // 开发辅助：把界面里的报错和日志转发到终端，方便排查问题
  win.webContents.on('console-message', (event) => {
    console.log(`[界面] ${event.message}`);
  });
  win.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error('[记账APP] 页面加载失败：', code, desc);
  });
  // 加载构建后的界面（由 vite build 生成）
  win.loadFile(path.join(__dirname, 'renderer', 'dist', 'index.html'));
  return win;
}

app.whenReady().then(() => {
  initDatabase();
  registerIpcHandlers();
  createWindow();

  // Mac 习惯：点击 Dock 图标且没有窗口时，重新开一个窗口
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Mac 习惯：关闭所有窗口后应用不退出；Windows 上则直接退出
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
