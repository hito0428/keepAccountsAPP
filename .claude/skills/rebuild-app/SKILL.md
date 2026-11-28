---
name: rebuild-app
description: 把「记账APP」重新打包成 Windows 安装包（.exe）。当用户说"重新打包"、"打一个新的安装包"、"生成安装包"或输入 /rebuild-app 时使用。
---

# 重新打包记账APP

## 打包步骤

1. 先打包界面代码（确保安装包包含最新的界面改动）：

   ```bash
   npm run build:renderer
   ```

2. 再生成 Windows 安装包：

   ```bash
   npm run dist:win
   ```

   这条命令用 electron-builder 把应用做成 NSIS 安装版（双击安装、可自选安装目录的 .exe）。
   命令里已配置国内镜像（npmmirror）下载打包依赖，通常需要 1-5 分钟，网络慢时可能更久，耐心等待；超时设置建议放到最长（10 分钟）。

3. 验证产物：检查 dist/ 目录里生成了 `记账APP Setup 1.0.0.exe`，并记下文件大小。

4. 打包成功要告诉用户：
   - 安装包的完整路径和大小
   - 双击安装即可；覆盖旧版安装不会影响账本数据（数据存在 AppData 目录，和安装包无关）

## 注意事项

- 安装包文件名里的版本号（1.0.0）来自 package.json 的 version；想换版本号，先改 package.json 再打包
- Mac 版打包命令是 `npm run dist:mac`，只能在 Mac 电脑上执行；Windows 电脑只打 Windows 包
- 安装包**未做代码签名**（没购买签名证书），安装时 Windows 可能提示"未知发布者"，选"仍要运行"即可，这是正常的
- 打包失败常见原因：
  - 网络问题下载不到打包依赖 → 直接重试
  - 界面打包（build:renderer）报错 → 先修复报错再重新打包
- 打包不会自动做 git 存档；如需要存档点，单独执行
