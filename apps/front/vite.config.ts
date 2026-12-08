import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Le serveur de dev et l'aperçu n'écoutent que sur la machine locale, sur le
// port que la gateway autorise par CORS (FRONT_ORIGIN dans .env.example).
const local = { host: '127.0.0.1', port: 5173, strictPort: true };

export default defineConfig({
  // Le .env racine, comme les autres apps. Seules les variables en VITE_ sont
  // transmises au navigateur : les secrets du .env n'y arrivent pas.
  envDir: '../..',
  plugins: [react()],
  preview: local,
  server: local,
});
