/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** `true` in `--mode mock`: the in-memory API replaces the network. */
  readonly VITE_API_MOCK?: string;
  /** `true` to include the `/ui` style guide in a production build. */
  readonly VITE_STYLEGUIDE?: string;
}
