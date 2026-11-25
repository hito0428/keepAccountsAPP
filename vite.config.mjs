import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 界面构建配置：源码在 renderer/ 下，构建产物输出到 renderer/dist/
export default defineConfig({
  root: 'renderer',
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
