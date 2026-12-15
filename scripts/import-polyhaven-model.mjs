#!/usr/bin/env node
/**
 * Import one approved Poly Haven CC0 glTF model into a single optimized Draco GLB.
 * The raw .gltf/.bin/texture bundle is removed only after every generated GLB
 * passes the Khronos glTF Validator.
 */
import { createRequire } from 'node:module';
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { processGltfAsset } from './lib/gltfProcess.mjs';

const require = createRequire(import.meta.url);
const gltfValidator = require('gltf-validator');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const APPROVED_ASSETS = {
  old_bed_frame: {
    source: 'old_bed_frame_1k.gltf',
    license: 'CC0-1.0',
  },
};

function assertSupportedAsset(assetId) {
  if (!Object.hasOwn(APPROVED_ASSETS, assetId)) {
    throw new Error(`Unsupported Poly Haven import id: ${assetId}`);
  }
}

async function validateWithKhronos(file) {
  const bytes = new Uint8Array(readFileSync(file));
  const report = await gltfValidator.validateBytes(bytes, {
    uri: path.basename(file),
    maxIssues: 1000,
  });
  const messages = report.issues?.messages ?? [];
  const errors = messages.filter((issue) => issue.severity === 0);
  const warnings = messages.filter((issue) => issue.severity === 1);

  if (errors.length > 0) {
    const details = errors.slice(0, 20).map((issue) =>
      `[${issue.code ?? 'GLTF'}] ${issue.message}`,
    );
    throw new Error(
      `Khronos validation failed for ${path.basename(file)} with ${errors.length} error(s):\n${details.join('\n')}`,
    );
  }

  console.log(
    `✓ Khronos glTF Validator: ${path.basename(file)} — 0 errors, ${warnings.length} warning(s)`,
  );
  for (const warning of warnings.slice(0, 8)) {
    console.warn(`  ⚠ ${warning.code ?? 'GLTF'}: ${warning.message}`);
  }
}

async function main() {
  const assetId = process.argv[2] ?? 'old_bed_frame';
  assertSupportedAsset(assetId);

  const asset = APPROVED_ASSETS[assetId];
  const assetDir = path.join(PUBLIC, 'models', 'polyhaven', assetId);
  const sourcePath = path.join(assetDir, asset.source);
  if (!existsSync(sourcePath)) {
    throw new Error(`Missing Poly Haven source bundle: ${path.relative(ROOT, sourcePath)}`);
  }

  const outBase = path.join(assetDir, assetId);
  const generated = [
    `${outBase}.glb`,
    `${outBase}.draco.glb`,
    `${outBase}.meshopt.glb`,
  ];
  for (const file of generated) rmSync(file, { force: true });

  const success = processGltfAsset({
    root: ROOT,
    srcPath: sourcePath,
    outBase,
    layout: 'single',
    skipLod: true,
    skipTextureCompress: true,
    exitOnFail: true,
  });
  if (!success) throw new Error(`GLB processing failed for ${assetId}`);

  for (const file of generated) {
    if (!existsSync(file) || statSync(file).size === 0) {
      throw new Error(`Missing or empty GLB output: ${path.relative(ROOT, file)}`);
    }
    await validateWithKhronos(file);
  }

  // This is a focused runtime asset: keep only the Draco version. The project
  // already ships the Draco decoder, and 1K textures keep the room budget small.
  const finalGlb = `${outBase}.draco.glb`;
  rmSync(`${outBase}.glb`, { force: true });
  rmSync(`${outBase}.meshopt.glb`, { force: true });

  // Drop source sidecars only after the optimized runtime model passed validation.
  rmSync(sourcePath, { force: true });
  rmSync(path.join(assetDir, 'old_bed_frame.bin'), { force: true });
  rmSync(path.join(assetDir, 'textures'), { recursive: true, force: true });

  console.log(
    `✓ Imported ${assetId} (${asset.license}): ${path.relative(ROOT, finalGlb)} — ${(statSync(finalGlb).size / 1024 / 1024).toFixed(2)} MB`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
