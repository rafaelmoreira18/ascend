import http from 'node:http';
import type { AddressInfo } from 'node:net';
import zlib from 'node:zlib';
import { isPublicAddress } from './address-guard';
import { NodeOutboundHttp, decode, guardedLookup, markerCounter } from './node-outbound-http';
import { OutboundError } from './outbound-http';

describe('markerCounter', () => {
  it('counts markers, including one split between two chunks', () => {
    const count = markerCounter('</item>');
    expect(count(Buffer.from('<item>a</item><item>b</it'))).toBe(1);
    expect(count(Buffer.from('em><item>c</item>'))).toBe(3);
    expect(count(Buffer.from('</'))).toBe(3);
    expect(count(Buffer.from('item>'))).toBe(4);
  });

  it('does not count the same marker twice', () => {
    const count = markerCounter('</item>');
    expect(count(Buffer.from('</item>'))).toBe(1);
    expect(count(Buffer.from('x'))).toBe(1);
  });
});

describe('decode', () => {
  it('reads UTF-8 by default and drops the byte order mark', () => {
    expect(decode(Buffer.from('﻿<rss>Café</rss>', 'utf8'))).toBe('<rss>Café</rss>');
  });

  it('honours the encoding of the XML declaration', () => {
    const xml = '<?xml version="1.0" encoding="ISO-8859-1"?><rss>Café</rss>';
    expect(decode(Buffer.from(xml, 'latin1'))).toContain('Café');
  });

  it('falls back to UTF-8 for an encoding nobody knows', () => {
    const xml = '<?xml version="1.0" encoding="x-klingon"?><rss>ok</rss>';
    expect(decode(Buffer.from(xml, 'utf8'))).toContain('<rss>ok</rss>');
  });
});

describe('guardedLookup', () => {
  const resolve = (host: string) =>
    new Promise<{ error: Error | null; address: unknown }>((done) => {
      guardedLookup(isPublicAddress)(host, {}, (error, address) => done({ error, address }));
    });

  it('refuses a name that resolves to loopback', async () => {
    const { error } = await resolve('localhost');
    expect(error).toBeInstanceOf(OutboundError);
    expect((error as OutboundError).reason).toBe('blocked_address');
  });
});

/**
 * The client against a real socket. A server on loopback is by definition what the guard refuses, so the
 * stream handling is exercised by a client whose rule also lets this one address through.
 */
describe('NodeOutboundHttp', () => {
  let server: http.Server;
  let base: string;

  beforeAll(async () => {
    server = http.createServer((request, response) => {
      const path = request.url ?? '/';
      if (path === '/loop') {
        response.writeHead(302, { Location: '/loop' }).end();
      } else if (path === '/gzip') {
        response.writeHead(200, { 'Content-Encoding': 'gzip' }).end(zlib.gzipSync('<rss>zipped</rss>'));
      } else if (path === '/big') {
        response.writeHead(200).end('x'.repeat(50_000));
      } else if (path === '/items') {
        // A long feed that arrives in pieces, as a real one does.
        response.writeHead(200);
        let sent = 0;
        const send = () => {
          if (sent === 100 || response.destroyed) return response.end();
          sent += 1;
          response.write('<item>1</item>'.repeat(50), () => setTimeout(send, 2));
        };
        send();
      } else if (path === '/slow') {
        setTimeout(() => response.writeHead(200).end('late'), 2_000).unref();
      } else if (path === '/missing') {
        response.writeHead(404).end('no');
      } else if (path === '/to-metadata') {
        response.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' }).end();
      } else {
        response.writeHead(200).end('<rss>plain</rss>');
      }
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((done) => server.close(done));
  });

  const client = new NodeOutboundHttp();
  const limits = { timeoutMs: 1_000, maxBytes: 10_000 };
  const reasonOf = async (work: Promise<unknown>): Promise<string> => {
    try {
      await work;
      return 'resolved';
    } catch (error) {
      return (error as OutboundError).reason;
    }
  };

  it('never connects to a loopback server', async () => {
    expect(await reasonOf(client.get(`${base}/`, limits))).toBe('blocked_address');
    expect(await reasonOf(client.get(base.replace('127.0.0.1', 'localhost'), limits))).toBe(
      'blocked_address',
    );
  });

  /** The same client, allowed to reach this test's own server and nothing else that is private. */
  const open = new NodeOutboundHttp((address) => address === '127.0.0.1' || isPublicAddress(address));

  it('reads a body and inflates gzip', async () => {
    expect((await open.get(`${base}/`, limits)).body).toBe('<rss>plain</rss>');
    expect((await open.get(`${base}/gzip`, limits)).body).toBe('<rss>zipped</rss>');
  });

  it('stops at the byte limit and says the body was cut', async () => {
    const response = await open.get(`${base}/big`, limits);
    expect(response.truncated).toBe(true);
    expect(response.body).toHaveLength(10_000);
  });

  it('stops after the requested number of markers', async () => {
    const response = await open.get(`${base}/items`, {
      timeoutMs: 2_000,
      maxBytes: 1_000_000,
      stopAfter: { marker: '</item>', count: 120 },
    });
    expect(response.truncated).toBe(true);
    const items = response.body.split('</item>').length - 1;
    expect(items).toBeGreaterThanOrEqual(120);
    // The download stopped at the piece that reached the count, far from the 5000 items on offer.
    expect(items).toBeLessThan(1000);
  });

  it('gives up on a slow server, a missing page and a redirect loop', async () => {
    expect(await reasonOf(open.get(`${base}/slow`, { ...limits, timeoutMs: 200 }))).toBe('timeout');
    expect(await reasonOf(open.get(`${base}/missing`, limits))).toBe('bad_status');
    expect(await reasonOf(open.get(`${base}/loop`, limits))).toBe('too_many_redirects');
  });

  it('refuses a redirect that points at the metadata service', async () => {
    expect(await reasonOf(open.get(`${base}/to-metadata`, limits))).toBe('blocked_address');
  });
});
