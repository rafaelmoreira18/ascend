import { deflateSync } from 'node:zlib';
import { DEMO_ART_KEYS, demoArtworks } from './demo/demo-art';
import { probeImage } from './image-probe';
import { encodeJpeg } from './jpeg-encoder';

/** The first bytes of a PNG: signature and IHDR. */
function pngHead(width: number, height: number): Buffer {
  const head = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head);
  head.writeUInt32BE(13, 8);
  head.write('IHDR', 12, 'latin1');
  head.writeUInt32BE(width, 16);
  head.writeUInt32BE(height, 20);
  return head;
}

function webpHead(chunk: 'VP8 ' | 'VP8L' | 'VP8X', width: number, height: number): Buffer {
  const head = Buffer.alloc(40);
  head.write('RIFF', 0, 'latin1');
  head.write('WEBP', 8, 'latin1');
  head.write(chunk, 12, 'latin1');
  if (chunk === 'VP8 ') {
    Buffer.from([0x9d, 0x01, 0x2a]).copy(head, 23);
    head.writeUInt16LE(width, 26);
    head.writeUInt16LE(height, 28);
  } else if (chunk === 'VP8L') {
    head[20] = 0x2f;
    head.writeUInt32LE(((width - 1) | ((height - 1) << 14)) >>> 0, 21);
  } else {
    head.writeUIntLE(width - 1, 24, 3);
    head.writeUIntLE(height - 1, 27, 3);
  }
  return head;
}

describe('probeImage', () => {
  it('reads a PNG', () => {
    expect(probeImage(pngHead(640, 480))).toEqual({ contentType: 'image/png', width: 640, height: 480 });
  });

  it('reads a JPEG, skipping the segments before the frame header', () => {
    const jpeg = encodeJpeg(24, 16, new Uint8Array(24 * 16 * 3).fill(120));
    expect(probeImage(jpeg)).toEqual({ contentType: 'image/jpeg', width: 24, height: 16 });
    // A large EXIF block in front of everything else, as cameras write it.
    const exif = Buffer.concat([Buffer.from([0xff, 0xe1, 0x40, 0x02]), Buffer.alloc(0x4000)]);
    const withExif = Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]);
    expect(probeImage(withExif)).toMatchObject({ width: 24, height: 16 });
  });

  it.each(['VP8 ', 'VP8L', 'VP8X'] as const)('reads a WebP (%s)', (chunk) => {
    expect(probeImage(webpHead(chunk, 1200, 900))).toEqual({
      contentType: 'image/webp',
      width: 1200,
      height: 900,
    });
  });

  it('refuses what is not one of the three image types, whatever it claims to be', () => {
    expect(
      probeImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')),
    ).toBeNull();
    expect(probeImage(Buffer.from('GIF89a' + '\0'.repeat(40), 'latin1'))).toBeNull();
    expect(probeImage(Buffer.from('%PDF-1.7' + '\0'.repeat(40), 'latin1'))).toBeNull();
    expect(probeImage(deflateSync(Buffer.alloc(100)))).toBeNull();
    expect(probeImage(Buffer.alloc(0))).toBeNull();
  });

  it('refuses a header that is cut short or has no size', () => {
    expect(probeImage(pngHead(640, 480).subarray(0, 20))).toBeNull();
    expect(probeImage(pngHead(0, 480))).toBeNull();
    // A JPEG whose frame header is beyond the bytes that were read.
    expect(probeImage(encodeJpeg(8, 8, new Uint8Array(8 * 8 * 3)).subarray(0, 40))).toBeNull();
  });
});

describe('demo artworks', () => {
  it('are nine committed JPEGs, small enough for a phone, with the dimensions they declare', () => {
    const artworks = demoArtworks();
    expect(artworks.map((art) => art.key)).toEqual([...DEMO_ART_KEYS]);
    for (const art of artworks) {
      expect(probeImage(art.body)).toEqual({
        contentType: 'image/jpeg',
        width: art.width,
        height: art.height,
      });
      expect(art.body.length).toBeLessThan(90 * 1024);
      expect(art.body.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));
    }
    // Read once per process.
    expect(demoArtworks()).toBe(artworks);
  });
});
