#!/usr/bin/env node
/**
 * Import the approved Volodka hero GLB and prepare animation-safe variants.
 *
 * Usage:
 *   npm run assets:import-volodka -- --source /absolute/path/man-base-character-rigged.glb
 *
 * Skinned hero geometry uses Meshopt, never Draco. All generated files are
 * staged and validated before replacing the current outputs. The previous
 * player manifest and asset remain untouched until a separate runtime review.
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_SOURCE = path.join(ROOT, 'assets-source/ai3dgen/npcs/man-base-character-rigged.glb');
const SOURCE_DIR = path.join(ROOT, 'assets-source/ai3dgen/npcs');
const OUT_DIR = path.join(ROOT, 'public/models/characters/volodka');
const OUT = path.join(OUT_DIR, 'volodka');

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function readGlbJson(file) {
  const bytes = readFileSync(file);
  if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF') {
    throw new Error(`Input is not a valid binary GLB: ${file}`);
  }
  const version = bytes.readUInt32LE(4);
  const declaredLength = bytes.readUInt32LE(8);
  if (version !== 2) throw new Error(`Only GLB 2.0 is supported (received version ${version}).`);
  if (declaredLength !== bytes.length) {
    throw new Error(`GLB length mismatch: header says ${declaredLength}, file has ${bytes.length} bytes.`);
  }

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32LE(offset);
    const type = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + length;
    if (end > bytes.length) throw new Error('GLB chunk extends beyond end of file.');
    if (type === 0x4e4f534a) {
      return JSON.parse(bytes.toString('utf8', start, end));
    }
    offset = end;
  }
  throw new Error('GLB JSON chunk was not found.');
}

function validateRig(file, { requireMeshopt = false } = {}) {
  const gltf = readGlbJson(file);
  const nodes = gltf.nodes ?? [];
  const names = new Set(nodes.map((node) => node.name).filter(Boolean));
  const required = [
    'Hips', 'Spine', 'Head',
    'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm',
    'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg',
  ];
  const missing = required.filter((name) => !names.has(name));
  const clips = (gltf.animations ?? []).map((clip) => clip.name ?? '');
  const skins = gltf.skins ?? [];

  if (skins.length === 0) throw new Error(`${path.basename(file)} has no skin/skeleton.`);
  if (missing.length) throw new Error(`${path.basename(file)} is missing required bones: ${missing.join(', ')}`);
  if (!clips.some((name) => /walk/i.test(name)) || !clips.some((name) => /run/i.test(name))) {
    throw new Error(`${path.basename(file)} lost required walk/run clips; found: ${clips.join(', ') || 'none'}`);
  }
  if (skins.some((skin) => !Array.isArray(skin.joints) || skin.joints.length < 20)) {
    throw new Error(`${path.basename(file)} contains an incomplete skin joint list.`);
  }
  if (requireMeshopt) {
    const extensions = new Set([...(gltf.extensionsUsed ?? []), ...(gltf.extensionsRequired ?? [])]);
    if (!extensions.has('EXT_meshopt_compression')) {
      throw new Error(`${path.basename(file)} is not Meshopt-compressed.`);
    }
  }

  const accessors = gltf.accessors ?? [];
  const triangleCount = (gltf.meshes ?? []).reduce((total, mesh) => total + (mesh.primitives ?? []).reduce((meshTotal, primitive) => {
    if ((primitive.mode ?? 4) !== 4) return meshTotal;
    const accessor = primitive.indices === undefined
      ? accessors[primitive.attributes?.POSITION]
      : accessors[primitive.indices];
    return meshTotal + Math.floor((accessor?.count ?? 0) / 3);
  }, 0), 0);

  return {
    joints: Math.max(...skins.map((skin) => skin.joints.length)),
    clips,
    meshCount: (gltf.meshes ?? []).length,
    triangleCount,
    vertexCount: (gltf.meshes ?? []).reduce((total, mesh) => total + (mesh.primitives ?? []).reduce((sum, primitive) => sum + (accessors[primitive.attributes?.POSITION]?.count ?? 0), 0), 0),
    extensions: gltf.extensionsUsed ?? [],
  };
}

function run(args, label) {
  const local = path.join(ROOT, 'node_modules/.bin/gltf-transform');
  const command = existsSync(local) ? local : 'npx';
  const commandArgs = existsSync(local) ? args : ['--yes', '@gltf-transform/cli@4.4.1', ...args];
  console.log(`\n▶ ${label}`);
  const result = spawnSync(command, commandArgs, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) throw new Error(`gltf-transform failed: ${label} (status ${result.status ?? 'unknown'})`);
}

const sourceArg = argValue('--source');
const source = path.resolve(sourceArg ?? DEFAULT_SOURCE);
if (!existsSync(source)) {
  console.error('Missing input GLB:', source);
  console.error('Expected assets-source/ai3dgen/npcs/man-base-character-rigged.glb or pass --source <file>.');
  process.exit(1);
}

mkdirSync(SOURCE_DIR, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });

const stagedSource = path.join(SOURCE_DIR, 'man-base-character-rigged.glb');
if (path.resolve(source) !== path.resolve(stagedSource)) copyFileSync(source, stagedSource);

const outputs = [
  { final: `${OUT}_lod0.glb`, stage: `${OUT}_lod0.staging.glb`, label: 'LOD0 source-quality' },
  { final: `${OUT}_lod0.meshopt.glb`, stage: `${OUT}_lod0.meshopt.staging.glb`, label: 'LOD0 Meshopt' },
  { final: `${OUT}_lod1.meshopt.glb`, stage: `${OUT}_lod1.meshopt.staging.glb`, label: 'LOD1 512px textures + Meshopt' },
  { final: `${OUT}_lod2.meshopt.glb`, stage: `${OUT}_lod2.meshopt.staging.glb`, label: 'LOD2 256px textures + Meshopt' },
];
const temporary = [
  `${OUT}_lod1.simplified.tmp.glb`,
  `${OUT}_lod2.simplified.tmp.glb`,
  `${OUT}_lod1.resize.tmp.glb`,
  `${OUT}_lod2.resize.tmp.glb`,
  ...outputs.map((entry) => entry.stage),
];

try {
  const sourceInfo = validateRig(stagedSource);
  console.log(`✓ Source rig: ${sourceInfo.joints} joints; ${sourceInfo.vertexCount.toLocaleString()} vertices; ${sourceInfo.triangleCount.toLocaleString()} triangles; ${sourceInfo.meshCount} mesh(es); clips: ${sourceInfo.clips.join(', ')}`);

  const [lod0, meshopt, lod1, lod2] = outputs.map((entry) => entry.stage);
  const lod1Simplified = `${OUT}_lod1.simplified.tmp.glb`;
  const lod2Simplified = `${OUT}_lod2.simplified.tmp.glb`;
  const lod1Resize = `${OUT}_lod1.resize.tmp.glb`;
  const lod2Resize = `${OUT}_lod2.resize.tmp.glb`;

  // Keep LOD0 byte-for-byte source-quality apart from the lossless Meshopt
  // encoding. Simplification is isolated to LOD1/LOD2.
  run(['copy', stagedSource, lod0], 'stage source → LOD0');
  run(['meshopt', lod0, meshopt], 'Meshopt-compress skinned hero LOD0');

  run(['simplify', lod0, lod1Simplified, '--ratio', '0.5', '--error', '0.005'], 'simplify LOD1 geometry to ~50%');
  run(['resize', lod1Simplified, lod1Resize, '--width', '512', '--height', '512'], 'resize LOD1 textures to 512px');
  run(['meshopt', lod1Resize, lod1], 'Meshopt-compress LOD1');

  run(['simplify', lod0, lod2Simplified, '--ratio', '0.2', '--error', '0.015'], 'simplify LOD2 geometry to ~20%');
  run(['resize', lod2Simplified, lod2Resize, '--width', '256', '--height', '256'], 'resize LOD2 textures to 256px');
  run(['meshopt', lod2Resize, lod2], 'Meshopt-compress LOD2');

  for (const entry of outputs) {
    const info = validateRig(entry.stage, { requireMeshopt: entry.label !== 'LOD0 source-quality' });
    console.log(`✓ ${entry.label}: ${info.joints} joints; ${info.vertexCount.toLocaleString()} vertices / ${info.triangleCount.toLocaleString()} triangles; clips preserved; ${info.extensions.join(', ') || 'no extensions'}`);
  }

  const lod0Info = validateRig(lod0);
  const lod1Info = validateRig(lod1, { requireMeshopt: true });
  const lod2Info = validateRig(lod2, { requireMeshopt: true });
  if (!(lod0Info.triangleCount > lod1Info.triangleCount && lod1Info.triangleCount > lod2Info.triangleCount)) {
    throw new Error(`Geometry LOD validation failed: LOD0=${lod0Info.triangleCount}, LOD1=${lod1Info.triangleCount}, LOD2=${lod2Info.triangleCount} triangles.`);
  }

  // Promote only after every variant passes structural, animation and
  // monotonically decreasing geometry checks.
  for (const entry of outputs) {
    copyFileSync(entry.stage, entry.final);
    unlinkSync(entry.stage);
    console.log(`✓ ${path.relative(ROOT, entry.final)} — ${(statSync(entry.final).size / 1024 / 1024).toFixed(2)} MB`);
  }
  console.log('\nImport complete. LOD1/LOD2 currently reduce texture resolution, not triangle count.');
  console.log('Keep the existing player manifest active until runtime skeleton, animation, visual and device-performance checks pass.');
} finally {
  for (const file of temporary) {
    try { unlinkSync(file); } catch {}
  }
}
