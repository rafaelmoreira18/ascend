import { isPublicAddress, parsePublicUrl } from './address-guard';
import { OutboundError } from './outbound-http';

describe('isPublicAddress', () => {
  it.each([
    '8.8.8.8',
    '151.101.1.67',
    '172.15.255.255',
    '172.32.0.1',
    '100.63.255.255',
    '2606:4700:4700::1111',
    '2a00:1450:4001:81b::200e',
  ])('accepts %s', (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    ['loopback', '127.0.0.1'],
    ['loopback, any host of the block', '127.8.9.10'],
    ['private 10/8', '10.1.2.3'],
    ['private 172.16/12', '172.16.0.1'],
    ['private 172.16/12, top', '172.31.255.255'],
    ['private 192.168/16', '192.168.1.10'],
    ['link-local, the cloud metadata service', '169.254.169.254'],
    ['link-local, the container metadata service', '169.254.170.2'],
    ['carrier-grade NAT', '100.64.0.1'],
    ['this network', '0.0.0.0'],
    ['multicast', '224.0.0.1'],
    ['broadcast', '255.255.255.255'],
    ['IPv6 loopback', '::1'],
    ['IPv6 unspecified', '::'],
    ['IPv6 unique local', 'fd12:3456:789a::1'],
    ['IPv6 link-local', 'fe80::1'],
    ['IPv6 link-local with a zone', 'fe80::1%eth0'],
    ['IPv4-mapped loopback', '::ffff:127.0.0.1'],
    ['IPv4-mapped private, hexadecimal', '::ffff:a00:1'],
    ['IPv4-mapped metadata, hexadecimal', '::ffff:a9fe:a9fe'],
    ['NAT64 of a private address', '64:ff9b::a00:1'],
    ['bracketed IPv6 loopback', '[::1]'],
    ['not an address', 'example.com'],
    ['empty', ''],
  ])('refuses %s (%s)', (_what, address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it('accepts a public address mapped into IPv6', () => {
    expect(isPublicAddress('::ffff:8.8.8.8')).toBe(true);
  });
});

describe('parsePublicUrl', () => {
  const reasonOf = (url: string): string => {
    try {
      parsePublicUrl(url);
      return 'accepted';
    } catch (error) {
      return (error as OutboundError).reason;
    }
  };

  it('accepts http and https to a host name or a public address', () => {
    expect(parsePublicUrl('https://feeds.example.com/show.xml').hostname).toBe('feeds.example.com');
    expect(parsePublicUrl('http://93.184.216.34:8080/feed').port).toBe('8080');
  });

  it.each([
    'file:///etc/passwd',
    'ftp://example.com/feed',
    'gopher://example.com',
    'javascript:alert(1)',
    'not a url',
    '',
  ])('refuses %s as an invalid URL', (url) => {
    expect(reasonOf(url)).toBe('invalid_url');
  });

  it('refuses credentials in the URL', () => {
    expect(reasonOf('https://user:secret@example.com/feed')).toBe('invalid_url');
  });

  it.each([
    'http://127.0.0.1/feed',
    'http://127.1/feed',
    'http://2130706433/feed',
    'http://0x7f.0.0.1/feed',
    'http://017700000001/feed',
    'http://[::1]:3200/api/v1/health',
    'http://[::ffff:127.0.0.1]/feed',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.5:5432/',
    'http://192.168.0.1/',
    'http://localhost:3200/',
    'http://api.localhost/',
    'http://db.internal/',
    'http://printer.local/',
  ])('refuses %s before resolving anything', (url) => {
    expect(reasonOf(url)).toBe('blocked_address');
  });
});
