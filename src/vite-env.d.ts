/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_QWEN_PROXY_HOST?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
