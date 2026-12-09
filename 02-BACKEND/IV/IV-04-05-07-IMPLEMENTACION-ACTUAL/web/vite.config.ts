import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const destino = process.env.COCINA_PROXY_TARGET ?? 'http://127.0.0.1:3000';
const proxy = Object.fromEntries(
  ['/api', '/docs', '/openapi.json', '/health'].map((path) => [path, destino]),
);

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy },
  preview: { host: '127.0.0.1', proxy },
});
