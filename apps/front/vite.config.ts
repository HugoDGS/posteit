import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Le serveur de dev et l'aperçu n'écoutent que sur la machine locale, sur le
// port que la gateway autorise par CORS (FRONT_ORIGIN dans .env.example).
const local = { host: '127.0.0.1', port: 5173, strictPort: true };

export default defineConfig({
  plugins: [react()],
  preview: local,
  server: local,
});
