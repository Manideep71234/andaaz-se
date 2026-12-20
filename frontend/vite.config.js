import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/samples': 'http://localhost:8000',
      '/mock-upload': 'http://localhost:8000',
      '/mock-media': 'http://localhost:8000',
    },
  },
});
