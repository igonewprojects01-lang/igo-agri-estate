/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PROJECTS_CSV_URL?: string;
  readonly VITE_PLOTS_CSV_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
