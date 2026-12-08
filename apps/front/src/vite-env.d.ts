/** Variables lues dans le .env racine. Vite ne transmet au navigateur que celles en VITE_. */
interface ImportMetaEnv {
  /** Adresse de la gateway, http://127.0.0.1:3000 si elle n'est pas définie. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
