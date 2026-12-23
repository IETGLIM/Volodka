import { describe, expect, it } from 'vitest';
import { validateGlbBuffer } from '@/config/glbBinaryAudit';

function makeGlb(document: Record<string, unknown>, binary?: Buffer): Buffer {
  const json = Buffer.from(JSON.stringify(document), 'utf8');
  const jsonPadding = (4 - (json.length % 4)) % 4;
  const jsonChunk = Buffer.concat([json, Buffer.alloc(jsonPadding, 0x20)]);
  const binaryPayload = binary ?? Buffer.alloc(0);
  const binaryPadding = (4 - (binaryPayload.length % 4)) % 4;
  const paddedBinary = Buffer.concat([binaryPayload, Buffer.alloc(binaryPadding)]);
  const hasBinary = binary !== undefined;
  const totalLength = 12 + 8 + jsonChunk.length + (hasBinary ? 8 + paddedBinary.length : 0);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  if (!hasBinary) return Buffer.concat([header, jsonHeader, jsonChunk]);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(paddedBinary.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, jsonChunk, binHeader, paddedBinary]);
}

function meshoptFallbackDocument() {
  return {
    asset: { version: '2.0', generator: 'meshopt-test' },
    extensionsUsed: ['EXT_meshopt_compression'],
    extensionsRequired: ['EXT_meshopt_compression'],
    buffers: [
      { byteLength: 4 },
      {
        byteLength: 4,
        extensions: { EXT_meshopt_compression: { fallback: true } },
      },
    ],
    bufferViews: [{
      buffer: 1,
      byteOffset: 0,
      byteLength: 4,
      extensions: {
        EXT_meshopt_compression: {
          buffer: 0,
          byteOffset: 0,
          byteLength: 4,
          byteStride: 4,
          count: 1,
          mode: 'ATTRIBUTES',
        },
      },
    }],
  };
}

describe('glbBinaryAudit', () => {
  it('accepts a complete glTF 2.0 GLB with an embedded buffer', () => {
    const glb = makeGlb({
      asset: { version: '2.0', generator: 'test' },
      buffers: [{ byteLength: 4 }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 4 }],
    }, Buffer.from([1, 2, 3, 4]));

    expect(validateGlbBuffer(glb)).toBeNull();
  });

  it('accepts a valid meshopt GLB with a no-URI fallback placeholder buffer', () => {
    const glb = makeGlb(meshoptFallbackDocument(), Buffer.from([1, 2, 3, 4]));
    expect(validateGlbBuffer(glb)).toBeNull();
  });

  it('accepts an untagged meshopt placeholder when every reference is redirected by the required extension', () => {
    const document = meshoptFallbackDocument();
    delete (document.buffers[1] as { extensions?: unknown }).extensions;
    expect(validateGlbBuffer(makeGlb(document, Buffer.from([1, 2, 3, 4])))).toBeNull();
  });

  it('rejects a meshopt placeholder when its extension is not required', () => {
    const document = meshoptFallbackDocument();
    document.extensionsRequired = [];
    expect(validateGlbBuffer(makeGlb(document, Buffer.from([1, 2, 3, 4])))).toContain(
      'extensionsRequired',
    );
  });

  it('rejects a fallback bufferView without its matching meshopt extension', () => {
    const document = meshoptFallbackDocument();
    delete (document.bufferViews[0] as { extensions?: unknown }).extensions;
    expect(validateGlbBuffer(makeGlb(document, Buffer.from([1, 2, 3, 4])))).toContain(
      'соответствующего EXT_meshopt_compression extension',
    );
  });

  it('rejects meshopt compressed data that points back to its own fallback buffer', () => {
    const document = meshoptFallbackDocument();
    const view = document.bufferViews[0] as {
      extensions: { EXT_meshopt_compression: { buffer: number } };
    };
    view.extensions.EXT_meshopt_compression.buffer = 1;
    expect(validateGlbBuffer(makeGlb(document, Buffer.from([1, 2, 3, 4])))).toContain(
      'fallback/dummy buffer',
    );
  });

  it('rejects meshopt compressed byte ranges that exceed their source buffer', () => {
    const document = meshoptFallbackDocument();
    const view = document.bufferViews[0] as {
      extensions: { EXT_meshopt_compression: { byteOffset: number } };
    };
    view.extensions.EXT_meshopt_compression.byteOffset = 4;
    expect(validateGlbBuffer(makeGlb(document, Buffer.from([1, 2, 3, 4])))).toContain(
      'compressed buffer',
    );
  });

  it('accepts a valid JSON-only GLB without an embedded buffer', () => {
    expect(validateGlbBuffer(makeGlb({ asset: { version: '2.0' } }))).toBeNull();
  });

  it('rejects a truncated or mismatched container length', () => {
    const glb = makeGlb({ asset: { version: '2.0' } });
    glb.writeUInt32LE(glb.length + 4, 8);
    expect(validateGlbBuffer(glb)).toContain('длина GLB');
    expect(validateGlbBuffer(glb.subarray(0, glb.length - 1))).toContain('длина GLB');
  });

  it('rejects a wrong magic signature or unsupported version', () => {
    const wrongMagic = makeGlb({ asset: { version: '2.0' } });
    wrongMagic.writeUInt32LE(0, 0);
    expect(validateGlbBuffer(wrongMagic)).toContain('сигнатура');

    const wrongVersion = makeGlb({ asset: { version: '2.0' } });
    wrongVersion.writeUInt32LE(1, 4);
    expect(validateGlbBuffer(wrongVersion)).toContain('2.0');
  });

  it('rejects malformed JSON and a missing embedded BIN chunk', () => {
    const malformed = makeGlb({ asset: { version: '2.0' } });
    malformed.fill(0x7b, 20);
    expect(validateGlbBuffer(malformed)).toContain('некорректный JSON');

    const missingBin = makeGlb({ asset: { version: '2.0' }, buffers: [{ byteLength: 4 }] }, undefined);
    expect(validateGlbBuffer(missingBin)).toContain('отсутствует BIN chunk');
  });

  it('rejects a BIN chunk placed after an unknown chunk', () => {
    const valid = makeGlb({
      asset: { version: '2.0' },
      buffers: [{ byteLength: 4 }],
    }, Buffer.from([1, 2, 3, 4]));
    const jsonLength = valid.readUInt32LE(12);
    const binOffset = 20 + jsonLength;
    const unknownHeader = Buffer.alloc(8);
    unknownHeader.writeUInt32LE(4, 0);
    unknownHeader.writeUInt32LE(0x12345678, 4);
    const unknownChunk = Buffer.concat([unknownHeader, Buffer.from([0, 0, 0, 0])]);
    const invalidOrder = Buffer.concat([
      valid.subarray(0, binOffset),
      unknownChunk,
      valid.subarray(binOffset),
    ]);
    invalidOrder.writeUInt32LE(invalidOrder.length, 8);

    expect(validateGlbBuffer(invalidOrder)).toContain('сразу после JSON');
  });

  it('rejects a glTF minVersion newer than the supported 2.0 schema', () => {
    const glb = makeGlb({ asset: { version: '2.0', minVersion: '2.1' } });
    expect(validateGlbBuffer(glb)).toContain('новее поддерживаемой');
  });

  it('rejects bufferViews that escape the declared buffer', () => {
    const glb = makeGlb({
      asset: { version: '2.0' },
      buffers: [{ byteLength: 4 }],
      bufferViews: [{ buffer: 0, byteOffset: 2, byteLength: 4 }],
    }, Buffer.from([1, 2, 3, 4]));
    expect(validateGlbBuffer(glb)).toContain('bufferViews[0] выходит');
  });
});
