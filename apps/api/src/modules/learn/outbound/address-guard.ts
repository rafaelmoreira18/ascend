import { BlockList, isIP } from 'node:net';
import { OutboundError } from './outbound-http';

/**
 * Feed URLs come from a public directory and, through it, from whoever publishes a feed. Fetching one
 * must never reach something only this server can see: its own loopback, the private network it runs
 * in, or the metadata service of the cloud (link-local). Every range that is not the public internet
 * is refused.
 */
const blocked = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, cloud metadata
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, broadcast
] as const) {
  blocked.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['64:ff9b::', 96], // NAT64: an IPv4 address in disguise
  ['2001:db8::', 32], // documentation
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['ff00::', 8], // multicast
] as const) {
  blocked.addSubnet(network, prefix, 'ipv6');
}

const MAPPED_IPV4 = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i;
const MAPPED_IPV4_HEX = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i;

/** `::ffff:10.0.0.1` and `::ffff:a00:1` are 10.0.0.1 wearing IPv6: judge the address inside. */
function unwrapMapped(address: string): string {
  const dotted = MAPPED_IPV4.exec(address);
  if (dotted) return dotted[1]!;
  const hex = MAPPED_IPV4_HEX.exec(address);
  if (!hex) return address;
  const high = parseInt(hex[1]!, 16);
  const low = parseInt(hex[2]!, 16);
  return `${high >> 8}.${high & 0xff}.${low >> 8}.${low & 0xff}`;
}

/** Decides whether the server may connect to an address. Production uses `isPublicAddress`. */
export type AddressRule = (address: string) => boolean;

/** True for an address on the public internet. Anything that is not an IP address is not public. */
export function isPublicAddress(address: string): boolean {
  const plain = unwrapMapped(address.replace(/^\[|\]$/g, '').replace(/%.*$/, ''));
  const family = isIP(plain);
  if (family === 0) return false;
  return !blocked.check(plain, family === 4 ? 'ipv4' : 'ipv6');
}

/**
 * Parses a URL the server is about to fetch and refuses what can be refused before any packet leaves:
 * a scheme other than http(s), credentials in the URL, and a host written as a non-public IP address.
 * A host name still has to be resolved; `guardedLookup` judges the addresses it resolves to.
 */
export function parsePublicUrl(raw: string, isAllowed: AddressRule = isPublicAddress): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new OutboundError('invalid_url', 'not a URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new OutboundError('invalid_url', `scheme ${url.protocol} is not allowed`);
  }
  if (url.username || url.password) throw new OutboundError('invalid_url', 'credentials are not allowed');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!host) throw new OutboundError('invalid_url', 'no host');
  // The URL parser has already normalised `0x7f.1`, `2130706433` and the like to dotted IPv4.
  if (isIP(host) !== 0 && !isAllowed(host)) {
    throw new OutboundError('blocked_address', 'the host is not a public address');
  }
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new OutboundError('blocked_address', 'the host is not a public name');
  }
  return url;
}
