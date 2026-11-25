// 生成应用图标：渲染品牌蓝渐变圆角方块 + 马头符号，截图为 512x512 PNG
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
      font-size: 296px; line-height: 1;
      -webkit-font-smoothing: antialiased;
    }
  </style></head><body><div id="icon">🐎</div></body></html>`;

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
