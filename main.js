// 主进程：负责创建窗口、管理数据库
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

// 让数据目录名为「黑马记账」（与产品文档第五章一致）
app.setName('黑马记账');

let db = null;
let dbPath = '';

// 内置分类（与产品文档第四章一致）
const BUILTIN_CATEGORIES = [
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

function initDatabase() {
  dbPath = path.join(app.getPath('userData'), 'heima.db');
  db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_id INTEGER,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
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

  // 首次启动：写入内置分类
  const { c } = db.prepare('SELECT COUNT(*) AS c FROM categories').get();
  if (c === 0) {
    const insert = db.prepare(
      'INSERT INTO categories (parent_id, name, sort_order) VALUES (?, ?, ?)'
    );
    BUILTIN_CATEGORIES.forEach((cat, i) => {
      const { lastInsertRowid } = insert.run(null, cat.name, i);
      cat.children.forEach((child, j) => insert.run(lastInsertRowid, child, j));
    });
    console.log(`[黑马记账] 首次启动，已写入 ${BUILTIN_CATEGORIES.length} 个一级分类`);
  }
  console.log(`[黑马记账] 数据库就绪：${dbPath}`);
}

// 今天的日期，格式 YYYY-MM-DD
function localDateStr(d = new Date()) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const PAYMENT_METHODS = ['现金', '微信', '支付宝', '银行卡', '其他'];

// 界面通过这里的「窗口」与数据库交互（后续里程碑继续扩充）
function registerIpcHandlers() {
  ipcMain.handle('db:getCategories', () =>
    db.prepare('SELECT id, parent_id, name, sort_order FROM categories ORDER BY sort_order, id').all()
  );
  ipcMain.handle('db:getDataPath', () => dbPath);

  // 记一笔 / 改一笔共用：校验数据，通过则返回整理好的字段，否则抛出人话报错
  function validateExpense(data) {
    const { amountCents, categoryId, date, note = '', paymentMethod } = data || {};
    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      throw new Error('金额不正确');
    }
    const cat = db.prepare('SELECT id, parent_id FROM categories WHERE id = ?').get(categoryId);
    if (!cat || cat.parent_id === null) {
      throw new Error('请选择二级分类');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      throw new Error('日期格式不正确');
    }
    if (!PAYMENT_METHODS.includes(paymentMethod)) {
      throw new Error('支付方式不正确');
    }
    return { amountCents, categoryId, date: String(date), note: String(note), paymentMethod };
  }

  // 记一笔：保存一条支出记录（校验通过才写入）
  ipcMain.handle('db:addExpense', (_event, data) => {
    const v = validateExpense(data);
    const { lastInsertRowid } = db
      .prepare(
        'INSERT INTO expenses (amount_cents, category_id, date, note, payment_method) VALUES (?, ?, ?, ?, ?)'
      )
      .run(v.amountCents, v.categoryId, v.date, v.note, v.paymentMethod);
    return { ok: true, id: Number(lastInsertRowid) };
  });

  // 改一笔：更新一条支出记录
  ipcMain.handle('db:updateExpense', (_event, data) => {
    const id = data?.id;
    const v = validateExpense(data);
    const r = db
      .prepare(
        "UPDATE expenses SET amount_cents = ?, category_id = ?, date = ?, note = ?, payment_method = ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
      )
      .run(v.amountCents, v.categoryId, v.date, v.note, v.paymentMethod, id);
    if (r.changes === 0) throw new Error('记录不存在');
    return { ok: true };
  });

  // 删一笔：删除一条支出记录
  ipcMain.handle('db:deleteExpense', (_event, id) => {
    const r = db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
    if (r.changes === 0) throw new Error('记录不存在');
    return { ok: true };
  });

  // 账单列表：支持按月份、按分类（大类或小类）、按关键字筛选，按日期倒序
  ipcMain.handle('db:getExpenses', (_event, filters = {}) => {
    const { month, categoryId, keyword } = filters;
    let sql = `
      SELECT e.*, c.name AS sub_name, p.name AS top_name, p.id AS top_id
      FROM expenses e
      JOIN categories c ON c.id = e.category_id
      LEFT JOIN categories p ON p.id = c.parent_id
    `;
    const conds = [];
    const params = [];
    if (month && /^\d{4}-\d{2}$/.test(String(month))) {
      conds.push('e.date LIKE ?');
      params.push(`${month}%`);
    }
    if (categoryId) {
      const cat = db.prepare('SELECT parent_id FROM categories WHERE id = ?').get(categoryId);
      if (cat) {
        if (cat.parent_id === null) {
          const subs = db.prepare('SELECT id FROM categories WHERE parent_id = ?').all(categoryId).map((r) => r.id);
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

  // 统计：某个月的总额、笔数、日均 + 各大类占比
  ipcMain.handle('db:getStatsByMonth', (_event, month) => {
    const m = String(month || '');
    if (!/^\d{4}-\d{2}$/.test(m)) throw new Error('月份格式不正确');
    const totalRow = db
      .prepare('SELECT COUNT(*) AS c, COALESCE(SUM(amount_cents), 0) AS total FROM expenses WHERE date LIKE ?')
      .get(`${m}%`);
    const byTop = db
      .prepare(
        `SELECT p.name AS name, SUM(e.amount_cents) AS totalCents
         FROM expenses e
         JOIN categories c ON c.id = e.category_id
         JOIN categories p ON p.id = c.parent_id
         WHERE e.date LIKE ?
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
      count: totalRow.c,
      totalCents: totalRow.total,
      avgDailyCents: totalRow.total / days,
      byTop,
    };
  });

  // 统计：近 12 个月每月总额（没有记录的月份补 0，保证趋势图连续）
  ipcMain.handle('db:getMonthlyTotals', () => {
    const months = [];
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const rows = db
      .prepare(
        'SELECT substr(date, 1, 7) AS m, COALESCE(SUM(amount_cents), 0) AS total, COUNT(*) AS c FROM expenses GROUP BY substr(date, 1, 7)'
      )
      .all();
    const map = Object.fromEntries(rows.map((r) => [r.m, r]));
    return months.map((m) => ({ month: m, totalCents: map[m]?.total || 0, count: map[m]?.c || 0 }));
  });

  // 今天已记的笔数和总额（金额以「分」为单位返回，界面再换算成元）
  ipcMain.handle('db:getTodaySummary', () => {
    const row = db
      .prepare(
        'SELECT COUNT(*) AS c, COALESCE(SUM(amount_cents), 0) AS total FROM expenses WHERE date = ?'
      )
      .get(localDateStr());
    return { count: row.c, totalCents: row.total };
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    title: '黑马记账',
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
    console.error('[黑马记账] 页面加载失败：', code, desc);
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
