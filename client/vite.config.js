import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // In dev, /api calls go to the Express server so no CORS setup is needed.
      '/api': 'http://localhost:4000',
    },
  },
});
