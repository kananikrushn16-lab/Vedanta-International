import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: '/admin/',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: false,
      },
      '/preview-assets': {
        target: 'http://localhost:4000',
        changeOrigin: false,
      },
      '/uploads': {
        target: 'http://localhost:4000',
        changeOrigin: false,
      },
    },
  },
});
