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

const MESHOPT_EXTENSION_NAMES = [
  'EXT_meshopt_compression',
  'KHR_meshopt_compression',
] as const;
type MeshoptExtensionName = (typeof MESHOPT_EXTENSION_NAMES)[number];

function asJsonObject(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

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
    if (typeof minVersion !== 'string' || !/^\d+\.\d+$/.test(minVersion)) {
      return 'asset.minVersion имеет некорректный формат';
    }
    const [minimumMajor, minimumMinor] = minVersion.split('.').map(Number);
    if (minimumMajor > 2 || (minimumMajor === 2 && minimumMinor > 0)) {
      return 'asset.minVersion требует glTF новее поддерживаемой версии 2.0';
    }
  }

  const buffersValue = jsonDocument.buffers;
  if (buffersValue !== undefined && !Array.isArray(buffersValue)) {
    return 'glTF buffers должен быть массивом';
  }
  const bufferViewsValue = jsonDocument.bufferViews;
  if (bufferViewsValue !== undefined && !Array.isArray(bufferViewsValue)) {
    return 'glTF bufferViews должен быть массивом';
  }

  const buffers = (Array.isArray(buffersValue) ? buffersValue : []) as unknown[];
  const bufferViews = (Array.isArray(bufferViewsValue) ? bufferViewsValue : []) as unknown[];
  const bufferEntries: Array<Record<string, unknown> | null> = buffers.map(asJsonObject);
  const bufferViewEntries: Array<Record<string, unknown> | null> = bufferViews.map(asJsonObject);

  const readExtensionSet = (
    field: 'extensionsUsed' | 'extensionsRequired',
  ): Set<string> | null => {
    const value = jsonDocument[field];
    if (value === undefined) return new Set<string>();
    if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) return null;
    return new Set(value as string[]);
  };
  const extensionsUsed = readExtensionSet('extensionsUsed');
  if (!extensionsUsed) return 'glTF extensionsUsed должен быть массивом строк';
  const extensionsRequired = readExtensionSet('extensionsRequired');
  if (!extensionsRequired) return 'glTF extensionsRequired должен быть массивом строк';
  for (const requiredExtension of extensionsRequired) {
    if (!extensionsUsed.has(requiredExtension)) {
      return 'glTF extensionsRequired содержит расширение, отсутствующее в extensionsUsed: ' + requiredExtension;
    }
  }

  for (let index = 0; index < bufferEntries.length; index += 1) {
    const entry = bufferEntries[index];
    if (!entry) return 'glTF buffers[' + index + '] должен быть объектом';
    if (!Number.isSafeInteger(entry.byteLength) || (entry.byteLength as number) < 0) {
      return 'glTF buffers[' + index + '].byteLength задан некорректно';
    }
    if (entry.uri !== undefined && (typeof entry.uri !== 'string' || entry.uri.length === 0)) {
      return 'glTF buffer URI должен быть непустой строкой';
    }
    if (entry.extensions !== undefined && !asJsonObject(entry.extensions)) {
      return 'glTF buffers[' + index + '].extensions должен быть объектом';
    }
  }
  for (let index = 0; index < bufferViewEntries.length; index += 1) {
    const entry = bufferViewEntries[index];
    if (!entry) return 'glTF bufferViews[' + index + '] должен быть объектом';
    if (entry.extensions !== undefined && !asJsonObject(entry.extensions)) {
      return 'glTF bufferViews[' + index + '].extensions должен быть объектом';
    }
  }

  // A non-first buffer without a URI is not necessarily corrupt. Meshopt uses
  // such buffers as uncompressed placeholders: bufferViews keep their required
  // core buffer reference, while EXT/KHR_meshopt_compression redirects capable
  // loaders to compressed bytes in another buffer.
  const fallbackBuffers = new Map<number, MeshoptExtensionName>();
  for (let index = 0; index < bufferEntries.length; index += 1) {
    const entry = bufferEntries[index]!;
    const bufferExtensions = asJsonObject(entry.extensions);
    const taggedExtensions: MeshoptExtensionName[] = [];
    for (const extensionName of MESHOPT_EXTENSION_NAMES) {
      const extensionValue = bufferExtensions?.[extensionName];
      if (extensionValue === undefined) continue;
      const extension = asJsonObject(extensionValue);
      if (!extension) {
        return 'glTF buffers[' + index + '].extensions.' + extensionName + ' должен быть объектом';
      }
      if (extension.fallback !== undefined && typeof extension.fallback !== 'boolean') {
        return 'glTF buffers[' + index + '].extensions.' + extensionName + '.fallback должен быть boolean';
      }
      if (extension.fallback === true) taggedExtensions.push(extensionName);
    }
    if (taggedExtensions.length > 1) {
      return 'glTF buffer[' + index + '] не может одновременно использовать EXT и KHR meshopt fallback';
    }
    if (taggedExtensions.length === 1) {
      if (index === 0 && entry.uri === undefined) {
        return 'первый GLB buffer зарезервирован для встроенного BIN chunk, а не для meshopt fallback';
      }
      fallbackBuffers.set(index, taggedExtensions[0]);
    }
  }

  // The fallback marker is optional in the extension. When it is absent, infer
  // a placeholder only if every core bufferView reference is redirected by the
  // same required meshopt extension. Arbitrary secondary no-URI buffers still
  // fail rather than being silently accepted.
  for (let index = 1; index < bufferEntries.length; index += 1) {
    const entry = bufferEntries[index]!;
    if (entry.uri !== undefined || fallbackBuffers.has(index)) continue;
    const referencingViews = bufferViewEntries.filter((view) => view?.buffer === index);
    const candidates = MESHOPT_EXTENSION_NAMES.filter((extensionName) =>
      extensionsRequired.has(extensionName) &&
      referencingViews.length > 0 &&
      referencingViews.every((view) => {
        const viewExtensions = asJsonObject(view?.extensions);
        return Boolean(asJsonObject(viewExtensions?.[extensionName]));
      }),
    );
    if (candidates.length !== 1) {
      return 'вторичный buffer без URI должен быть явно обозначен или полностью использоваться через required meshopt bufferView extensions';
    }
    fallbackBuffers.set(index, candidates[0]);
  }

  let expectsBinaryChunk = false;
  for (let index = 0; index < bufferEntries.length; index += 1) {
    const entry = bufferEntries[index]!;
    if (entry.uri !== undefined) continue;

    if (index === 0) {
      expectsBinaryChunk = true;
      if (binaryChunkLength === undefined) return 'для встроенного GLB buffer отсутствует BIN chunk';
      const byteLength = entry.byteLength as number;
      if (byteLength > binaryChunkLength || binaryChunkLength - byteLength > 3) {
        return 'размер BIN chunk не соответствует buffers[0].byteLength';
      }
      continue;
    }

    const extensionName = fallbackBuffers.get(index);
    if (!extensionName) {
      return 'вторичный GLB buffer без URI не разрешается как meshopt fallback';
    }
    if (!extensionsUsed.has(extensionName)) {
      return 'meshopt fallback buffer требует ' + extensionName + ' в extensionsUsed';
    }
    if (!extensionsRequired.has(extensionName)) {
      return 'meshopt fallback buffer без URI требует ' + extensionName + ' в extensionsRequired';
    }
  }

  if (binaryChunkLength !== undefined && !expectsBinaryChunk) {
    return 'GLB содержит BIN chunk, но JSON не объявляет встроенный buffer';
  }

  for (let index = 0; index < bufferViewEntries.length; index += 1) {
    const entry = bufferViewEntries[index]!;
    const bufferIndex = entry.buffer;
    const byteOffset = entry.byteOffset ?? 0;
    const byteLength = entry.byteLength;
    if (!Number.isSafeInteger(bufferIndex) || (bufferIndex as number) < 0 ||
        (bufferIndex as number) >= bufferEntries.length ||
        !Number.isSafeInteger(byteOffset) || (byteOffset as number) < 0 ||
        !Number.isSafeInteger(byteLength) || (byteLength as number) <= 0) {
      return 'glTF bufferViews[' + index + '] содержит некорректный buffer, offset или length';
    }

    const sourceBuffer = bufferEntries[bufferIndex as number]!;
    if ((byteOffset as number) + (byteLength as number) > (sourceBuffer.byteLength as number)) {
      return 'glTF bufferViews[' + index + '] выходит за пределы исходного buffer';
    }
    if (entry.byteStride !== undefined &&
        (!Number.isSafeInteger(entry.byteStride) || (entry.byteStride as number) < 4 ||
         (entry.byteStride as number) > 252 || (entry.byteStride as number) % 4 !== 0)) {
      return 'glTF bufferViews[' + index + '].byteStride имеет недопустимое значение';
    }

    const viewExtensions = asJsonObject(entry.extensions);
    const meshoptExtensions = MESHOPT_EXTENSION_NAMES.filter((extensionName) =>
      viewExtensions?.[extensionName] !== undefined,
    );
    if (meshoptExtensions.length > 1) {
      return 'glTF bufferViews[' + index + '] не может одновременно использовать EXT и KHR meshopt compression';
    }

    const fallbackExtension = fallbackBuffers.get(bufferIndex as number);
    const meshoptExtension = meshoptExtensions[0];
    if (fallbackExtension && meshoptExtension !== fallbackExtension) {
      return 'glTF bufferViews[' + index + '] ссылается на meshopt fallback buffer без соответствующего ' + fallbackExtension + ' extension';
    }

    if (!meshoptExtension) continue;
    const compression = asJsonObject(viewExtensions?.[meshoptExtension]);
    if (!compression) {
      return 'glTF bufferViews[' + index + '].extensions.' + meshoptExtension + ' должен быть объектом';
    }
    const compressedBufferIndex = compression.buffer;
    const compressedByteOffset = compression.byteOffset ?? 0;
    const compressedByteLength = compression.byteLength;
    if (!Number.isSafeInteger(compressedBufferIndex) ||
        (compressedBufferIndex as number) < 0 ||
        (compressedBufferIndex as number) >= bufferEntries.length ||
        !Number.isSafeInteger(compressedByteOffset) ||
        (compressedByteOffset as number) < 0 ||
        !Number.isSafeInteger(compressedByteLength) ||
        (compressedByteLength as number) <= 0) {
      return 'glTF bufferViews[' + index + '].extensions.' + meshoptExtension + ' содержит некорректный buffer, offset или length';
    }
    if (!Number.isSafeInteger(compression.byteStride) || (compression.byteStride as number) <= 0 ||
        !Number.isSafeInteger(compression.count) || (compression.count as number) <= 0 ||
        typeof compression.mode !== 'string' || compression.mode.length === 0) {
      return 'glTF bufferViews[' + index + '].extensions.' + meshoptExtension + ' содержит некорректные byteStride, count или mode';
    }

    const compressedBuffer = bufferEntries[compressedBufferIndex as number]!;
    if (fallbackBuffers.has(compressedBufferIndex as number) ||
        (compressedBuffer.uri === undefined && (compressedBufferIndex as number) !== 0)) {
      return 'meshopt compression data не может ссылаться на fallback/dummy buffer';
    }
    if ((compressedByteOffset as number) + (compressedByteLength as number) >
        (compressedBuffer.byteLength as number)) {
      return 'glTF bufferViews[' + index + '].extensions.' + meshoptExtension + ' выходит за пределы compressed buffer';
    }
  }

  return null;
}

/** Convenience wrapper for tests and in-memory validation. */
export function validateGlbBuffer(buffer: Buffer): string | null {
  return validateGlbContainer((offset, length) => buffer.subarray(offset, offset + length), buffer.length);
}
