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

// 界面通过这里的「窗口」与数据库交互（后续里程碑继续扩充）
function registerIpcHandlers() {
  ipcMain.handle('db:getCategories', () =>
    db.prepare('SELECT id, parent_id, name, sort_order FROM categories ORDER BY sort_order, id').all()
  );
  ipcMain.handle('db:getDataPath', () => dbPath);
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
