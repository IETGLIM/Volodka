#!/usr/bin/env node
/**
 * Import the user-approved Volodka hero GLB and prepare animation-safe variants.
 *
 * Usage:
 *   npm run assets:import-volodka -- --source /absolute/path/man-base-character-rigged.glb
 *
 * Skinned hero geometry uses Meshopt, not Draco. The repository's own rig
 * optimization guidance reserves Meshopt for skinned characters because the
 * Draco path has caused animation/skin compatibility problems in this project.
 * This script deliberately does not delete the previous hero asset: that is a
 * separate cleanup step after the new binaries are committed and verified.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, unlinkSync } from 'node:fs';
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
  if (bytes.toString('ascii', 0, 4) !== 'glTF') throw new Error('Input is not a binary GLB (glTF magic missing).');
  const version = bytes.readUInt32LE(4);
  if (version !== 2) throw new Error(`Only GLB 2.0 is supported (received version ${version}).`);
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32LE(offset);
    const type = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (type === 0x4e4f534a) return JSON.parse(bytes.toString('utf8', start, start + length));
    offset = start + length;
  }
  throw new Error('GLB JSON chunk was not found.');
}

function validateRig(file) {
  const gltf = readGlbJson(file);
  const names = new Set((gltf.nodes ?? []).map((node) => node.name).filter(Boolean));
  const required = ['Hips', 'Spine', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg'];
  const missing = required.filter((name) => !names.has(name));
  const clips = (gltf.animations ?? []).map((clip) => clip.name);
  if (!gltf.skins?.length) throw new Error('The hero model has no skin/skeleton.');
  if (missing.length) throw new Error(`Rig is missing required bones: ${missing.join(', ')}`);
  if (!clips.some((name) => /walk/i.test(name)) || !clips.some((name) => /run/i.test(name))) {
    throw new Error(`Expected embedded walk and run clips; found: ${clips.join(', ') || 'none'}`);
  }
  console.log(`✓ Rig validated: ${gltf.skins[0].joints.length} joints; clips: ${clips.join(', ')}`);
  return gltf;
}

function run(args, label) {
  const local = path.join(ROOT, 'node_modules/.bin/gltf-transform');
  const command = existsSync(local) ? local : 'npx';
  const commandArgs = existsSync(local) ? args : ['--yes', '@gltf-transform/cli@4.4.1', ...args];
  console.log(`\n▶ ${label}`);
  const result = spawnSync(command, commandArgs, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) throw new Error(`gltf-transform failed: ${label}`);
}

const sourceArg = argValue('--source');
const source = path.resolve(sourceArg ?? DEFAULT_SOURCE);
if (!existsSync(source)) {
  console.error('Missing input GLB:', source);
  console.error('The approved file is expected at assets-source/ai3dgen/npcs/man-base-character-rigged.glb; alternatively pass --source <file>.');
  process.exit(1);
}

validateRig(source);
mkdirSync(SOURCE_DIR, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });
const stagedSource = path.join(SOURCE_DIR, 'man-base-character-rigged.glb');
if (path.resolve(source) !== path.resolve(stagedSource)) copyFileSync(source, stagedSource);

const lod0 = `${OUT}_lod0.glb`;
const optimized = `${lod0}.optimized.tmp.glb`;
const meshopt = `${OUT}_lod0.meshopt.glb`;
const lod1Resize = `${OUT}_lod1.resize.tmp.glb`;
const lod2Resize = `${OUT}_lod2.resize.tmp.glb`;
const lod1 = `${OUT}_lod1.meshopt.glb`;
const lod2 = `${OUT}_lod2.meshopt.glb`;

run(['copy', stagedSource, lod0], 'copy source → hero LOD0');
run(['optimize', lod0, optimized, '--texture-compress', 'false'], 'optimize baseline without changing texture encoding');
copyFileSync(optimized, lod0);
run(['meshopt', lod0, meshopt], 'Meshopt-compress skinned hero');
run(['resize', lod0, lod1Resize, '--width', '512', '--height', '512'], 'prepare LOD1 textures (512px)');
run(['meshopt', lod1Resize, lod1], 'Meshopt-compress LOD1');
run(['resize', lod0, lod2Resize, '--width', '256', '--height', '256'], 'prepare LOD2 textures (256px)');
run(['meshopt', lod2Resize, lod2], 'Meshopt-compress LOD2');

for (const file of [optimized, lod1Resize, lod2Resize]) {
  try { unlinkSync(file); } catch {}
}
for (const file of [lod0, meshopt, lod1, lod2]) {
  console.log(`✓ ${path.relative(ROOT, file)} — ${(statSync(file).size / 1024 / 1024).toFixed(2)} MB`);
}
console.log('\nImport complete. Keep the current manifest active until these generated GLBs are committed; then switch hero LOD URLs to the Meshopt variants and run assets:validate.');
