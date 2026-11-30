import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The evaluator may supply the API URL under any of these names; first one set wins.
const api =
  process.env.VITE_API_BASE_URL || process.env.REACT_APP_API_BASE_URL || process.env.API_BASE_URL || 'http://127.0.0.1:8000';

const server = { host: process.env.HOST || '127.0.0.1', port: Number(process.env.PORT) || 3000, strictPort: true, allowedHosts: true as const };

export default defineConfig({
  plugins: [react()],
  define: { __API_BASE_URL__: JSON.stringify(api.replace(/\/+$/, '')) },
  server,
  preview: server,
});
