// vitest.config.mjs —— 测试平台的专属配置（2026-11-29）
// 用 .mjs 扩展名（新版语法格式），放在项目根目录：
// 避免 Vitest 误用 renderer/ 下的界面打包配置，并告诉它考题在 tests/ 文件夹里
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    // 本机环境下 forks/threads 模式会报"内部状态未初始化"（worker 全局注入失败），
    // vmForks 模式实测可用（2026-11-29）
    pool: 'vmForks',
  },
});
