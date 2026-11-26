# 📒 记账APP

> 原名「黑马记账」—— 一款运行在 Windows 和 Mac 电脑上的个人记账应用，帮你记录每一笔收支，看清钱花在了哪里。

<div align="center">
  <img src="assets/icon.png" alt="应用图标" width="128" />
</div>

## ✨ 功能特性

- **📝 记一笔**：支出 / 收入随时切换；金额自动校验（正数、最多两位小数）；两级分类联动选择；日期默认今天可改；备注、支付方式（现金 / 微信 / 支付宝 / 银行卡 / 其他）一应俱全
- **📋 账单**：按时间倒序展示所有收支（收入绿色 +¥ 显示）；支持按月、分类、类型筛选和关键字搜索；每条记录可编辑、可删除
- **📊 统计**：本月收入 / 支出 / 结余 / 日均支出四张卡片；支出分类占比饼图；近 12 个月收支对比柱状图；可切换月份
- **⚙️ 设置**：自定义分类——可新增、改名、删除自建的一级大类与二级小类，预置分类锁定保护；一键导出 CSV 备份（Excel / WPS 可直接打开）；打开数据所在文件夹
- **🔒 数据隐私**：所有账本数据 100% 保存在本机，不连接任何服务器、不需要注册账号

## 🛠️ 技术栈

| 技术 | 用途 |
|---|---|
| Electron 45 | 桌面应用框架（把网页技术装进桌面外壳） |
| React 19 + Vite | 界面开发与构建 |
| SQLite（node:sqlite） | 本地数据库，Electron 内置、零额外依赖 |
| ECharts | 统计图表 |

## 🚀 快速开始（开发模式运行）

1. 安装 [Node.js](https://nodejs.org)（建议最新 LTS 版本）
2. 克隆仓库并进入目录：

   ```bash
   git clone https://github.com/hito0428/keepAccountsAPP.git
   cd keepAccountsAPP
   ```

3. 安装依赖并启动（首次下载 Electron 约需几分钟）：

   ```bash
   npm install
   npm start
   ```

## 📦 打包安装包

```bash
npm run dist:win   # 生成 Windows 安装包（NSIS 安装版，产物在 dist 目录）
npm run dist:mac   # 生成 Mac 安装包（需在 Mac 电脑上执行）
npm run make:icon  # 重新生成应用图标（蓝色渐变 + 账本图案）
```

> Windows 版采用 NSIS 安装向导，可自选安装位置；安装、卸载均不影响账本数据。

## 📁 数据存储与备份

数据文件为本地 SQLite 数据库：

- Windows：`C:\Users\用户名\AppData\Roaming\黑马记账\heima.db`
- Mac：`~/Library/Application Support/黑马记账/heima.db`

> 说明：APP 曾用名「黑马记账」，更名后数据仍存放在「黑马记账」文件夹中，属正常现象。

换电脑或重装系统前，请到「设置」页导出 CSV 备份；也可以直接把 `heima.db` 文件拷贝到新电脑的相同位置，账本原样迁移。

## 📁 项目结构

```text
├── main.js               # Electron 主进程：窗口、数据库、IPC
├── preload.js            # 渲染进程与主进程之间的安全桥接
├── renderer/             # 界面源码（React + Vite）
│   └── src/components/   # 页面与组件
├── scripts/make-icon.js  # 图标生成脚本
├── assets/icon.png       # 应用图标
└── dist/                 # 打包产物（已排除出 git）
```

## 📄 许可证

[MIT](LICENSE)
