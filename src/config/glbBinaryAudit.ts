/**
 * Bounded structural validation for binary glTF 2.0 containers.
 *
 * Reads only the header, chunk headers, and JSON chunk. Large BIN payloads
 * are skipped by offset, so the scene audit does not load every model into RAM.
 */

export type GlbReadAt = (offset: number, length: number) => Buffer;

const GLB_MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const GLB_HEADER_BYTES = 12;
const CHUNK_HEADER_BYTES = 8;

function readExact(readAt: GlbReadAt, offset: number, length: number): Buffer | null {
  const chunk = readAt(offset, length);
  return chunk.length === length ? chunk : null;
}

/**
 * Returns null for a structurally sound GLB, otherwise a diagnostic suitable
 * for the production-readiness report.
 */
export function validateGlbContainer(readAt: GlbReadAt, fileSize: number): string | null {
  if (!Number.isSafeInteger(fileSize) || fileSize < GLB_HEADER_BYTES + CHUNK_HEADER_BYTES + 4) {
    return 'GLB короче минимального контейнера';
  }

  const header = readExact(readAt, 0, GLB_HEADER_BYTES);
  if (!header) return 'не удалось прочитать 12-байтовый заголовок GLB';
  if (header.readUInt32LE(0) !== GLB_MAGIC) return 'неверная бинарная сигнатура glTF';
  if (header.readUInt32LE(4) !== 2) return 'поддерживается только бинарный glTF 2.0';
  const declaredLength = header.readUInt32LE(8);
  if (declaredLength !== fileSize) return 'длина GLB в заголовке не совпадает с размером файла';

  let offset = GLB_HEADER_BYTES;
  let chunkIndex = 0;
  let jsonDocument: Record<string, unknown> | undefined;
  let binaryChunkLength: number | undefined;

  while (offset < declaredLength) {
    if (offset + CHUNK_HEADER_BYTES > declaredLength) {
      return 'обрезан заголовок GLB chunk';
    }

    const chunkHeader = readExact(readAt, offset, CHUNK_HEADER_BYTES);
    if (!chunkHeader) return 'не удалось прочитать заголовок GLB chunk';
    const chunkLength = chunkHeader.readUInt32LE(0);
    const chunkType = chunkHeader.readUInt32LE(4);
    const chunkDataOffset = offset + CHUNK_HEADER_BYTES;
    const chunkEnd = chunkDataOffset + chunkLength;

    if (chunkLength === 0 || chunkLength % 4 !== 0 || chunkEnd > declaredLength || !Number.isSafeInteger(chunkEnd)) {
      return 'GLB chunk имеет нулевую, невыровненную или выходящую за файл длину';
    }

    if (chunkIndex === 0 && chunkType !== JSON_CHUNK) {
      return 'первым GLB chunk должен быть JSON';
    }

    if (chunkType === JSON_CHUNK) {
      if (jsonDocument) return 'GLB содержит более одного JSON chunk';
      const jsonBytes = readExact(readAt, chunkDataOffset, chunkLength);
      if (!jsonBytes) return 'JSON chunk GLB обрезан';
      try {
        const parsed: unknown = JSON.parse(jsonBytes.toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return 'корень JSON chunk должен быть объектом glTF';
        }
        jsonDocument = parsed as Record<string, unknown>;
      } catch {
        return 'JSON chunk GLB содержит некорректный JSON';
      }
    } else if (chunkType === BIN_CHUNK) {
      if (chunkIndex !== 1) return 'BIN chunk GLB должен находиться сразу после JSON chunk';
      if (binaryChunkLength !== undefined) return 'GLB содержит более одного BIN chunk';
      binaryChunkLength = chunkLength;
    }

    offset = chunkEnd;
    chunkIndex += 1;
  }

  if (offset !== declaredLength) return 'границы GLB chunks не совпадают с длиной контейнера';
  if (!jsonDocument) return 'в GLB отсутствует JSON chunk';

  const asset = jsonDocument.asset;
  if (!asset || typeof asset !== 'object' || Array.isArray(asset) ||
      (asset as Record<string, unknown>).version !== '2.0') {
    return 'JSON chunk не объявляет asset.version=2.0';
  }
  const minVersion = (asset as Record<string, unknown>).minVersion;
  if (minVersion !== undefined) {
    if (typeof minVersion !== 'string' || !/^\\d+\\.\\d+$/.test(minVersion)) {
      return 'asset.minVersion имеет некорректный формат';
    }
    const [minimumMajor, minimumMinor] = minVersion.split('.').map(Number);
    if (minimumMajor > 2 || (minimumMajor === 2 && minimumMinor > 0)) {
      return 'asset.minVersion требует glTF новее поддерживаемой версии 2.0';
    }
  }

  const buffers = jsonDocument.buffers;
  if (buffers !== undefined && !Array.isArray(buffers)) return 'glTF buffers должен быть массивом';

  let expectsBinaryChunk = false;
  if (Array.isArray(buffers)) {
    for (let index = 0; index < buffers.length; index += 1) {
      const buffer = buffers[index];
      if (!buffer || typeof buffer !== 'object' || Array.isArray(buffer)) {
        return 'glTF buffers[' + index + '] должен быть объектом';
      }
      const entry = buffer as Record<string, unknown>;
      if (!Number.isSafeInteger(entry.byteLength) || (entry.byteLength as number) < 0) {
        return 'glTF buffers[' + index + '].byteLength задан некорректно';
      }
      if (entry.uri === undefined) {
        if (index !== 0) return 'только первый GLB buffer может ссылаться на встроенный BIN chunk';
        expectsBinaryChunk = true;
        if (binaryChunkLength === undefined) return 'для встроенного GLB buffer отсутствует BIN chunk';
        const byteLength = entry.byteLength as number;
        if (byteLength > binaryChunkLength || binaryChunkLength - byteLength > 3) {
          return 'размер BIN chunk не соответствует buffers[0].byteLength';
        }
      } else if (typeof entry.uri !== 'string' || entry.uri.length === 0) {
        return 'glTF buffer URI должен быть непустой строкой';
      }
    }
  }

  if (binaryChunkLength !== undefined && !expectsBinaryChunk) {
    return 'GLB содержит BIN chunk, но JSON не объявляет встроенный buffer';
  }

  const bufferViews = jsonDocument.bufferViews;
  if (bufferViews !== undefined && !Array.isArray(bufferViews)) {
    return 'glTF bufferViews должен быть массивом';
  }
  if (Array.isArray(bufferViews)) {
    const knownBuffers = Array.isArray(buffers) ? buffers : [];
    for (let index = 0; index < bufferViews.length; index += 1) {
      const view = bufferViews[index];
      if (!view || typeof view !== 'object' || Array.isArray(view)) {
        return 'glTF bufferViews[' + index + '] должен быть объектом';
      }
      const entry = view as Record<string, unknown>;
      const bufferIndex = entry.buffer;
      const byteOffset = entry.byteOffset ?? 0;
      const byteLength = entry.byteLength;
      if (!Number.isSafeInteger(bufferIndex) || (bufferIndex as number) < 0 ||
          (bufferIndex as number) >= knownBuffers.length ||
          !Number.isSafeInteger(byteOffset) || (byteOffset as number) < 0 ||
          !Number.isSafeInteger(byteLength) || (byteLength as number) <= 0) {
        return 'glTF bufferViews[' + index + '] содержит некорректный buffer, offset или length';
      }
      const sourceBuffer = knownBuffers[bufferIndex as number] as Record<string, unknown>;
      if ((byteOffset as number) + (byteLength as number) > (sourceBuffer.byteLength as number)) {
        return 'glTF bufferViews[' + index + '] выходит за пределы исходного buffer';
      }
      if (entry.byteStride !== undefined &&
          (!Number.isSafeInteger(entry.byteStride) || (entry.byteStride as number) < 4 ||
           (entry.byteStride as number) > 252 || (entry.byteStride as number) % 4 !== 0)) {
        return 'glTF bufferViews[' + index + '].byteStride имеет недопустимое значение';
      }
    }
  }

  return null;
}

/** Convenience wrapper for tests and in-memory validation. */
export function validateGlbBuffer(buffer: Buffer): string | null {
  return validateGlbContainer((offset, length) => buffer.subarray(offset, offset + length), buffer.length);
}
