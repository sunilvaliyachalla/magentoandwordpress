import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the ERP calls /bff/* on its own origin and Vite forwards it to
// the BFF, so the session cookie stays first-party and no CORS is needed.
// In production, serve the built app and the BFF behind the same domain
// (e.g. erp.yourdomain.com/ and erp.yourdomain.com/bff).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/bff': {
        target: process.env.ERP_BFF_URL ?? 'http://localhost:4000',
        changeOrigin: false,
      },
    },
  },
});
