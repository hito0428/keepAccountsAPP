// 生成应用图标：渲染品牌蓝渐变圆角方块 + 白色账本图案（2026-11-27 用户拍板重绘，原名马头），截图为 512x512 PNG
// 用法：npx electron scripts/make-icon.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    html, body { margin: 0; padding: 0; background: transparent; }
    #icon {
      width: 512px; height: 512px;
      background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%);
      border-radius: 118px;
      display: flex; align-items: center; justify-content: center;
    }
  </style></head><body><div id="icon">
  <svg width="290" height="330" viewBox="0 0 290 330" xmlns="http://www.w3.org/2000/svg">
    <rect x="6" y="10" width="278" height="310" rx="26" fill="#ffffff"/>
    <path d="M6 36 A26 26 0 0 1 32 10 L52 10 L52 320 L32 320 A26 26 0 0 1 6 294 Z" fill="#bfdbfe"/>
    <rect x="72" y="44" width="186" height="30" rx="10" fill="#2563eb"/>
    <rect x="72" y="100" width="186" height="16" rx="8" fill="#dbeafe"/>
    <rect x="72" y="136" width="186" height="16" rx="8" fill="#dbeafe"/>
    <rect x="72" y="172" width="186" height="16" rx="8" fill="#dbeafe"/>
    <rect x="72" y="208" width="186" height="16" rx="8" fill="#dbeafe"/>
    <text x="246" y="288" font-family="'Microsoft YaHei','PingFang SC',sans-serif" font-size="60" font-weight="bold" fill="#2563eb" text-anchor="middle">¥</text>
  </svg>
  </div></body></html>`;

  const win = new BrowserWindow({
    width: 512,
    height: 512,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: { offscreen: true },
  });
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  // 等一帧，确保渲染完成
  await new Promise((r) => setTimeout(r, 600));
  const image = await win.webContents.capturePage();
  const outDir = path.join(__dirname, '..', 'assets');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'icon.png'), image.toPNG());
  console.log('[图标] 已生成 assets/icon.png');
  app.quit();
});
