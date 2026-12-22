import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// base './'：产物可放在任意静态托管的任意子路径下
export default defineConfig({ base: './', plugins: [react()], server: { port: 5173 }, preview: { port: 4173, strictPort: true } });
