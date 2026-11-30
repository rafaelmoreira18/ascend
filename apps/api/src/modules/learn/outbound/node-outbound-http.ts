import type { LookupAddress } from 'node:dns';
import { lookup as dnsLookup } from 'node:dns';
import type { IncomingMessage } from 'node:http';
import http from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import type { Readable } from 'node:stream';
import zlib from 'node:zlib';
import type { AddressRule } from './address-guard';
import { isPublicAddress, parsePublicUrl } from './address-guard';
import type { OutboundRequest, OutboundResponse } from './outbound-http';
import { OutboundError, OutboundHttp } from './outbound-http';

const MAX_REDIRECTS = 4;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const USER_AGENT = 'Ascend/1.0 (podcast catalog; reads public RSS feeds)';

/**
 * DNS resolution that refuses a name unless every address it resolves to is allowed. The socket connects
 * to an address this function returned, so the address that was judged is the address that is used:
 * a name cannot answer "public" to the check and "127.0.0.1" to the connection (DNS rebinding).
 */
export function guardedLookup(isAllowed: AddressRule): LookupFunction {
  return (hostname, options, callback) => {
    dnsLookup(hostname, { ...options, all: true }, (error, result) => {
      if (error) return callback(error, '', 0);
      const addresses = result as LookupAddress[];
      if (addresses.length === 0 || addresses.some((entry) => !isAllowed(entry.address))) {
        const refusal = new OutboundError('blocked_address', `${hostname} resolves to a non-public address`);
        return callback(refusal as NodeJS.ErrnoException, '', 0);
      }
      if (options.all) return callback(null, addresses);
      return callback(null, addresses[0]!.address, addresses[0]!.family);
    });
  };
}

type Exchange = { redirect: string } | { body: Buffer; truncated: boolean };

/**
 * GET with the guards a server needs before it fetches a URL somebody else chose: http(s) only, public
 * addresses only (checked again on every redirect), a cap on redirects, on time and on bytes. It never
 * sends cookies or credentials, and it reads text: nothing fetched here is stored or served as a file.
 */
export class NodeOutboundHttp extends OutboundHttp {
  private readonly lookup: LookupFunction;

  /** `isAllowed` exists for the unit tests, whose server can only live on loopback. */
  constructor(private readonly isAllowed: AddressRule = isPublicAddress) {
    super();
    this.lookup = guardedLookup(isAllowed);
  }

  async get(rawUrl: string, request: OutboundRequest): Promise<OutboundResponse> {
    const deadline = Date.now() + request.timeoutMs;
    let url = parsePublicUrl(rawUrl, this.isAllowed);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const exchange = await this.exchange(url, request, deadline);
      if ('body' in exchange) {
        return { body: decode(exchange.body), truncated: exchange.truncated, url: url.toString() };
      }
      // A redirect is a new URL chosen by the other side: it goes through the same checks.
      url = parsePublicUrl(new URL(exchange.redirect, url).toString(), this.isAllowed);
    }
    throw new OutboundError('too_many_redirects');
  }

  private exchange(url: URL, request: OutboundRequest, deadline: number): Promise<Exchange> {
    return new Promise<Exchange>((resolve, reject) => {
      const remaining = deadline - Date.now();
      if (remaining <= 0) return reject(new OutboundError('timeout'));

      let settled = false;
      const finish = (outcome: Exchange | OutboundError) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        outgoing.destroy();
        if (outcome instanceof OutboundError) reject(outcome);
        else resolve(outcome);
      };

      const transport = url.protocol === 'https:' ? https : http;
      const outgoing = transport.request(url, {
        method: 'GET',
        // A socket per request: the guarded lookup runs for every connection.
        agent: false,
        lookup: this.lookup,
        headers: {
          Accept: request.accept ?? '*/*',
          'Accept-Encoding': 'gzip, deflate, br',
          'User-Agent': USER_AGENT,
        },
      });
      const timer = setTimeout(() => finish(new OutboundError('timeout')), remaining);

      outgoing.on('error', (error) => finish(toOutboundError(error)));
      outgoing.on('response', (response) => {
        const status = response.statusCode ?? 0;
        if (REDIRECTS.has(status) && response.headers.location) {
          response.resume();
          return finish({ redirect: response.headers.location });
        }
        if (status !== 200) {
          response.resume();
          return finish(new OutboundError('bad_status', String(status)));
        }
        readBody(response, request, finish);
      });
      outgoing.end();
    });
  }
}

function toOutboundError(error: unknown): OutboundError {
  if (error instanceof OutboundError) return error;
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  return new OutboundError('network', code ?? (error as Error | undefined)?.message);
}

function decompressed(response: IncomingMessage): Readable {
  switch ((response.headers['content-encoding'] ?? '').toLowerCase()) {
    case 'gzip':
    case 'x-gzip':
      return response.pipe(zlib.createGunzip());
    case 'deflate':
      return response.pipe(zlib.createInflate());
    case 'br':
      return response.pipe(zlib.createBrotliDecompress());
    default:
      return response;
  }
}

/** Collects the decoded body up to the limits of the request, whichever comes first. */
function readBody(
  response: IncomingMessage,
  request: OutboundRequest,
  finish: (outcome: Exchange | OutboundError) => void,
): void {
  const stream = decompressed(response);
  const chunks: Buffer[] = [];
  const counter = request.stopAfter ? markerCounter(request.stopAfter.marker) : null;
  let size = 0;

  stream.on('data', (chunk: Buffer) => {
    const room = request.maxBytes - size;
    if (chunk.length >= room) {
      chunks.push(chunk.subarray(0, room));
      return finish({ body: Buffer.concat(chunks), truncated: true });
    }
    chunks.push(chunk);
    size += chunk.length;
    if (counter && request.stopAfter && counter(chunk) >= request.stopAfter.count) {
      finish({ body: Buffer.concat(chunks), truncated: true });
    }
  });
  stream.on('end', () => finish({ body: Buffer.concat(chunks), truncated: false }));
  stream.on('error', (error) => finish(toOutboundError(error)));
  response.on('error', (error) => finish(toOutboundError(error)));
}

/** Counts occurrences of an ASCII marker in a stream of chunks, including ones split across two chunks. */
export function markerCounter(marker: string): (chunk: Buffer) => number {
  const needle = Buffer.from(marker, 'latin1');
  let carry = Buffer.alloc(0);
  let count = 0;
  return (chunk) => {
    const window = Buffer.concat([carry, chunk]);
    let from = 0;
    for (;;) {
      const at = window.indexOf(needle, from);
      if (at === -1) break;
      count += 1;
      from = at + needle.length;
    }
    // Keep the tail that could be the start of a marker completed by the next chunk.
    const keepFrom = Math.max(from, window.length - (needle.length - 1));
    carry = window.subarray(keepFrom);
    return count;
  };
}

const XML_ENCODING = /^<\?xml[^>]*encoding=["']([\w-]+)["']/i;

/** Feeds are UTF-8 unless their XML declaration says otherwise; a few old ones are Latin-1. */
export function decode(body: Buffer): string {
  const declared = XML_ENCODING.exec(body.subarray(0, 200).toString('latin1'))?.[1];
  if (declared && !/^utf-?8$/i.test(declared)) {
    try {
      return new TextDecoder(declared).decode(body);
    } catch {
      /* An encoding this runtime does not know: read it as UTF-8 and let the parser cope. */
    }
  }
  return new TextDecoder('utf-8').decode(body);
}
