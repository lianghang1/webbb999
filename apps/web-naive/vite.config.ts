import { defineConfig } from '@vben/vite-config';

// 本地开发直连的线上后端：OpenResty(80) 同时托管前端静态资源和 /api 反代
const API_TARGET = 'http://43.143.28.36';

export default defineConfig(async () => {
  return {
    application: {},
    vite: {
      server: {
        proxy: {
          // === mock 统一前缀：带 /api/mock 的请求全部走本地 mock 服务 ===
          // 前端原型接口路径统一写成 /mock/cemetery/...（见 src/api/cemetery/*）
          // rewrite 去掉 /mock，还原成 mock 服务实际路由 /api/cemetery/...
          // 墓园域（含 area/grid/tomb）全走 mock，线上真实后端同名接口不受影响。
          '/api/mock': {
            changeOrigin: true,
            target: 'http://localhost:5320',
            rewrite: (path) => path.replace(/^\/api\/mock/, '/api'),
          },

          // === 兜底：其余（系统管理/认证/dashboard）走线上真实后端 ===
          '/api': {
            changeOrigin: true,
            target: API_TARGET,
            ws: true,
          },
        },
      },
    },
  };
});
