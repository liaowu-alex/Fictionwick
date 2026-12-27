/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BUILD_ID?: string
  readonly VITE_API_BASE_URL?: string
  readonly VITE_BACKEND_PROXY_TARGET?: string
  readonly VITE_POLL_MS?: string
  readonly VITE_HTTP_TIMEOUT_MS?: string
}
