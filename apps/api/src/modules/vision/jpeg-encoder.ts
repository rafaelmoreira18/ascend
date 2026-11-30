/**
 * A baseline JPEG encoder (ITU T.81): 8x8 DCT, the standard quantization and Huffman tables of Annex K,
 * no chroma subsampling. It exists for one job, turning the demo pictures drawn in code into small files
 * without adding an image library to the API, and is small enough to read in one sitting.
 */

/** Natural (row by row) index of a coefficient -> its position in the zigzag scan. */
const ZIGZAG = [
  0, 1, 5, 6, 14, 15, 27, 28, 2, 4, 7, 13, 16, 26, 29, 42, 3, 8, 12, 17, 25, 30, 41, 43, 9, 11, 18, 24, 31,
  40, 44, 53, 10, 19, 23, 32, 39, 45, 52, 54, 20, 22, 33, 38, 46, 51, 55, 60, 21, 34, 37, 47, 50, 56, 59, 61,
  35, 36, 48, 49, 57, 58, 62, 63,
];

const LUMA_QUANT = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22,
  29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103,
  121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
];

const CHROMA_QUANT = [
  17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99,
  99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99,
  99, 99, 99, 99, 99, 99, 99, 99, 99, 99,
];

interface HuffmanSpec {
  /** How many codes there are of each length, 1 to 16 bits. */
  counts: number[];
  symbols: number[];
}

const DC_SYMBOLS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const DC_LUMA: HuffmanSpec = {
  counts: [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
  symbols: DC_SYMBOLS,
};
const DC_CHROMA: HuffmanSpec = {
  counts: [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0],
  symbols: DC_SYMBOLS,
};

const AC_LUMA: HuffmanSpec = {
  counts: [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d],
  symbols: [
    0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22,
    0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33,
    0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x34,
    0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55,
    0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76,
    0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96,
    0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5,
    0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4,
    0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1,
    0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa,
  ],
};

const AC_CHROMA: HuffmanSpec = {
  counts: [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77],
  symbols: [
    0x00, 0x01, 0x02, 0x03, 0x11, 0x04, 0x05, 0x21, 0x31, 0x06, 0x12, 0x41, 0x51, 0x07, 0x61, 0x71, 0x13,
    0x22, 0x32, 0x81, 0x08, 0x14, 0x42, 0x91, 0xa1, 0xb1, 0xc1, 0x09, 0x23, 0x33, 0x52, 0xf0, 0x15, 0x62,
    0x72, 0xd1, 0x0a, 0x16, 0x24, 0x34, 0xe1, 0x25, 0xf1, 0x17, 0x18, 0x19, 0x1a, 0x26, 0x27, 0x28, 0x29,
    0x2a, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54,
    0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75,
    0x76, 0x77, 0x78, 0x79, 0x7a, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x92, 0x93, 0x94,
    0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3,
    0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2,
    0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea,
    0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa,
  ],
};

interface HuffmanTable {
  codes: Uint16Array;
  lengths: Uint8Array;
}

/** Canonical codes: symbols of the same length get consecutive values, shorter lengths come first. */
function buildTable(spec: HuffmanSpec): HuffmanTable {
  const codes = new Uint16Array(256);
  const lengths = new Uint8Array(256);
  let code = 0;
  let next = 0;
  for (let length = 1; length <= 16; length += 1) {
    for (let i = 0; i < spec.counts[length - 1]!; i += 1) {
      const symbol = spec.symbols[next]!;
      codes[symbol] = code;
      lengths[symbol] = length;
      code += 1;
      next += 1;
    }
    code <<= 1;
  }
  return { codes, lengths };
}

function scaledQuant(base: readonly number[], quality: number): Uint8Array {
  const scale = quality < 50 ? 5000 / quality : 200 - quality * 2;
  return Uint8Array.from(base, (value) => Math.min(255, Math.max(1, Math.floor((value * scale + 50) / 100))));
}

/** cos((2x + 1) u pi / 16) with the DCT's normalisation folded in, indexed [u * 8 + x]. */
const COSINES = (() => {
  const table = new Float64Array(64);
  for (let u = 0; u < 8; u += 1) {
    for (let x = 0; x < 8; x += 1) {
      table[u * 8 + x] = (Math.cos(((2 * x + 1) * u * Math.PI) / 16) * (u === 0 ? Math.SQRT1_2 : 1)) / 2;
    }
  }
  return table;
})();

class BitWriter {
  private readonly bytes: number[] = [];
  private buffer = 0;
  private filled = 0;

  write(value: number, length: number): void {
    for (let bit = length - 1; bit >= 0; bit -= 1) {
      this.buffer = (this.buffer << 1) | ((value >> bit) & 1);
      this.filled += 1;
      if (this.filled === 8) this.flushByte();
    }
  }

  /** Pads the last byte with ones, as the standard asks. */
  finish(): Buffer {
    while (this.filled !== 0) this.write(1, 1);
    return Buffer.from(this.bytes);
  }

  private flushByte(): void {
    this.bytes.push(this.buffer);
    // A data byte of FF would read as a marker: it is followed by a zero.
    if (this.buffer === 0xff) this.bytes.push(0);
    this.buffer = 0;
    this.filled = 0;
  }
}

const bitLength = (value: number): number => (value === 0 ? 0 : 32 - Math.clz32(value));

function segment(marker: number, payload: number[]): Buffer {
  const length = payload.length + 2;
  return Buffer.from([0xff, marker, length >> 8, length & 0xff, ...payload]);
}

function quantSegment(id: number, table: Uint8Array): Buffer {
  const scan = new Array<number>(64);
  for (let i = 0; i < 64; i += 1) scan[ZIGZAG[i]!] = table[i]!;
  return segment(0xdb, [id, ...scan]);
}

const huffmanSegment = (id: number, spec: HuffmanSpec): Buffer =>
  segment(0xc4, [id, ...spec.counts, ...spec.symbols]);

/**
 * Encodes 8-bit RGB pixels (three bytes per pixel, row by row) as a baseline JPEG.
 * `quality` is the usual 1 to 100 scale.
 */
export function encodeJpeg(width: number, height: number, rgb: Uint8Array, quality = 84): Buffer {
  if (rgb.length !== width * height * 3) throw new Error('Pixel buffer does not match the dimensions');
  const quant = [scaledQuant(LUMA_QUANT, quality), scaledQuant(CHROMA_QUANT, quality)] as const;
  const dc = [buildTable(DC_LUMA), buildTable(DC_CHROMA)] as const;
  const ac = [buildTable(AC_LUMA), buildTable(AC_CHROMA)] as const;

  const writer = new BitWriter();
  const block = new Float64Array(64);
  const rows = new Float64Array(64);
  const scan = new Int32Array(64);
  const previousDc = [0, 0, 0];

  const encodeBlock = (component: number, startX: number, startY: number): void => {
    const table = component === 0 ? 0 : 1;
    // Colour conversion and level shift; pixels past the edge repeat the last row and column.
    for (let y = 0; y < 8; y += 1) {
      const sourceY = Math.min(height - 1, startY + y);
      for (let x = 0; x < 8; x += 1) {
        const at = (sourceY * width + Math.min(width - 1, startX + x)) * 3;
        const r = rgb[at]!;
        const g = rgb[at + 1]!;
        const b = rgb[at + 2]!;
        block[y * 8 + x] =
          component === 0
            ? 0.299 * r + 0.587 * g + 0.114 * b - 128
            : component === 1
              ? -0.168736 * r - 0.331264 * g + 0.5 * b
              : 0.5 * r - 0.418688 * g - 0.081312 * b;
      }
    }
    // Two-dimensional DCT as two one-dimensional passes: rows, then columns.
    for (let y = 0; y < 8; y += 1) {
      for (let u = 0; u < 8; u += 1) {
        let sum = 0;
        for (let x = 0; x < 8; x += 1) sum += block[y * 8 + x]! * COSINES[u * 8 + x]!;
        rows[y * 8 + u] = sum;
      }
    }
    for (let u = 0; u < 8; u += 1) {
      for (let v = 0; v < 8; v += 1) {
        let sum = 0;
        for (let y = 0; y < 8; y += 1) sum += rows[y * 8 + u]! * COSINES[v * 8 + y]!;
        const natural = v * 8 + u;
        scan[ZIGZAG[natural]!] = Math.round(sum / quant[table][natural]!);
      }
    }

    const difference = scan[0]! - previousDc[component]!;
    previousDc[component] = scan[0]!;
    writeValue(dc[table], 0, difference);

    let last = 63;
    while (last > 0 && scan[last] === 0) last -= 1;
    let run = 0;
    for (let i = 1; i <= last; i += 1) {
      const value = scan[i]!;
      if (value === 0) {
        run += 1;
        continue;
      }
      while (run > 15) {
        writer.write(ac[table].codes[0xf0]!, ac[table].lengths[0xf0]!);
        run -= 16;
      }
      writeValue(ac[table], run, value);
      run = 0;
    }
    if (last < 63) writer.write(ac[table].codes[0]!, ac[table].lengths[0]!);
  };

  /** A (run, size) symbol followed by the value's own bits; negatives are stored as value - 1. */
  const writeValue = (table: HuffmanTable, run: number, value: number): void => {
    const size = bitLength(Math.abs(value));
    const symbol = (run << 4) | size;
    writer.write(table.codes[symbol]!, table.lengths[symbol]!);
    if (size > 0) writer.write(value < 0 ? value + (1 << size) - 1 : value, size);
  };

  for (let y = 0; y < height; y += 8) {
    for (let x = 0; x < width; x += 8) {
      for (let component = 0; component < 3; component += 1) encodeBlock(component, x, y);
    }
  }

  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0x00, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    quantSegment(0, quant[0]),
    quantSegment(1, quant[1]),
    // Baseline frame: 8 bits, three components, each sampled 1x1.
    segment(0xc0, [
      8,
      height >> 8,
      height & 0xff,
      width >> 8,
      width & 0xff,
      3,
      1,
      0x11,
      0,
      2,
      0x11,
      1,
      3,
      0x11,
      1,
    ]),
    huffmanSegment(0x00, DC_LUMA),
    huffmanSegment(0x10, AC_LUMA),
    huffmanSegment(0x01, DC_CHROMA),
    huffmanSegment(0x11, AC_CHROMA),
    segment(0xda, [3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0]),
    writer.finish(),
    Buffer.from([0xff, 0xd9]),
  ]);
}
