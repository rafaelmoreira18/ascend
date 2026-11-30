import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';

/**
 * A local stand-in for the CloudFront distribution of `infra/lib/constructs/edge.ts`, so the browser
 * suite exercises the production build the way a visitor gets it: one origin, the app shell for
 * client-side routes, hashed assets cached forever, `/api/*` forwarded to the API with the
 * `X-Origin-Verify` secret, the same response headers (content security policy included) and
 * compressed text. It is test tooling: no range requests, no conditional requests.
 */
export interface EdgeOptions {
  /** Folder of the production build (`vite build`). */
  dist: string;
  port: number;
  apiPort: number;
  /** Sent to the API as `X-Origin-Verify`, as CloudFront does. */
  originVerifySecret: string;
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt']);

/** Mirrors `inlineScriptHashes` of the edge construct: the theme script of index.html is admitted by hash. */
function inlineScriptHashes(html: string): string[] {
  const hashes: string[] = [];
  for (const match of html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    const body = match[1] ?? '';
    if (body.trim()) hashes.push(`'sha256-${createHash('sha256').update(body).digest('base64')}'`);
  }
  return hashes;
}

/** Mirrors `contentSecurityPolicy` of the edge construct (no upload hosts: uploads are local here). */
export function contentSecurityPolicy(indexHtml: string): string {
  return [
    "default-src 'self'",
    ["script-src 'self'", ...inlineScriptHashes(indexHtml)].join(' '),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export async function startEdge(options: EdgeOptions): Promise<{ origin: string; close(): Promise<void> }> {
  const dist = path.resolve(options.dist);
  const indexHtml = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const csp = contentSecurityPolicy(indexHtml);
  const compressed = new Map<string, Buffer>();

  const securityHeaders: http.OutgoingHttpHeaders = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };

  function serveFile(request: http.IncomingMessage, response: http.ServerResponse, file: string): void {
    const extension = path.extname(file);
    const relative = path.relative(dist, file).split(path.sep).join('/');
    const immutable = relative.startsWith('assets/');
    const headers: http.OutgoingHttpHeaders = {
      ...securityHeaders,
      'Content-Type': TYPES[extension] ?? 'application/octet-stream',
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      Vary: 'Accept-Encoding',
    };
    if (!immutable) {
      headers['Content-Security-Policy'] = csp;
      headers['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=(), payment=(), usb=()';
    }
    let body: Buffer = fs.readFileSync(file);
    if (COMPRESSIBLE.has(extension) && /\bgzip\b/.test(String(request.headers['accept-encoding'] ?? ''))) {
      let packed = compressed.get(file);
      if (!packed) {
        packed = zlib.gzipSync(body);
        compressed.set(file, packed);
      }
      body = packed;
      headers['Content-Encoding'] = 'gzip';
    }
    headers['Content-Length'] = body.length;
    response.writeHead(200, headers);
    response.end(request.method === 'HEAD' ? undefined : body);
  }

  function proxyToApi(request: http.IncomingMessage, response: http.ServerResponse): void {
    const forwardedFor = [request.headers['x-forwarded-for'], request.socket.remoteAddress]
      .filter(Boolean)
      .join(', ');
    const upstream = http.request(
      {
        host: '127.0.0.1',
        port: options.apiPort,
        method: request.method,
        path: request.url,
        headers: {
          ...request.headers,
          'x-forwarded-for': forwardedFor,
          'x-origin-verify': options.originVerifySecret,
        },
      },
      (answer) => {
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(response);
      },
    );
    upstream.on('error', () => {
      if (!response.headersSent) response.writeHead(502, { 'Content-Type': 'text/plain' });
      response.end('The API did not answer');
    });
    request.pipe(upstream);
  }

  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://edge.local');
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return proxyToApi(request, response);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, securityHeaders).end();
      return;
    }

    // The same rule as the CloudFront function: a last segment without an extension is a client route.
    const lastSegment = url.pathname.slice(url.pathname.lastIndexOf('/') + 1);
    const wanted = lastSegment.includes('.') ? decodeURIComponent(url.pathname) : '/index.html';
    const file = path.join(dist, path.normalize(wanted));
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.writeHead(404, { ...securityHeaders, 'Content-Type': 'text/plain' }).end('Not found');
      return;
    }
    serveFile(request, response, file);
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port, '127.0.0.1', resolve);
  });

  return {
    origin: `http://127.0.0.1:${options.port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
