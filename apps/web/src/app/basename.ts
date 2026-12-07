/**
 * Routes are written from `/`; the build may be served under a sub-path (`base` in vite.config.ts, e.g.
 * `/ascend/` for the hosted demo). Vite's `BASE_URL` always ends in a slash, React Router's basename must not.
 */
export const routerBasename = (baseUrl: string): string => baseUrl.replace(/\/+$/, '') || '/';
