import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Forward /api/* calls to the Express server so the React code
    // can use relative URLs like fetch('/api/health') with no CORS setup.
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
});
