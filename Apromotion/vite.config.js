import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = `http://127.0.0.1:${env.PORT || 4177}`;
  return {
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 4178,
    strictPort: true,
    proxy: { '/api': apiTarget, '/admin': apiTarget },
  },
  build: { outDir: 'dist', emptyOutDir: true },
  };
});
