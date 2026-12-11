#!/usr/bin/env node
/**
 * Rebuild the canonical adult Volodka hero and prepare animation-safe variants.
 *
 * Default input is the currently shipped, grounded CC0 production GLB.
 * An alternate source may be supplied with --source <file>, but must retain
 * the canonical 24-joint rig and usable walk + run/sprint clips.
 *
 * Skinned hero geometry uses Meshopt, never Draco. All generated files are
 * staged and validated before replacing the current outputs. Meshopt LOD1/LOD2
 * remain unreferenced until visual and device-performance results are reviewed.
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
const DEFAULT_SOURCE = path.join(ROOT, 'public/models/characters/volodka/volodka_lod0.glb');
const SOURCE_DIR = path.join(ROOT, 'assets-source/grab3d');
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
  const skins = gltf.skins ?? [];
  if (skins.length === 0) throw new Error(`${path.basename(file)} has no skin/skeleton.`);

  const skin = skins[0];
  const jointIndices = skin.joints ?? [];
  if (!Array.isArray(jointIndices) || jointIndices.length < 20) {
    throw new Error(`${path.basename(file)} contains an incomplete skin joint list.`);
  }
  if (new Set(jointIndices).size !== jointIndices.length) {
    throw new Error(`${path.basename(file)} contains duplicate skin joint references.`);
  }
  const invalidJoint = jointIndices.find((index) => !Number.isInteger(index) || index < 0 || index >= nodes.length);
  if (invalidJoint !== undefined) {
    throw new Error(`${path.basename(file)} references missing skin joint node ${invalidJoint}.`);
  }

  const jointNames = new Set(jointIndices.map((index) => nodes[index]?.name).filter(Boolean));
  const required = [
    'Hips', 'Spine', 'Head',
    'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm',
    'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg',
  ];
  const missing = required.filter((name) => !jointNames.has(name));
  if (missing.length) {
    throw new Error(`${path.basename(file)} is missing required skin joints: ${missing.join(', ')}`);
  }

  const clips = gltf.animations ?? [];
  const clipNames = clips.map((clip) => clip.name ?? '');
  const accessors = gltf.accessors ?? [];
  const meshes = gltf.meshes ?? [];
  const skinnedMeshNodes = nodes.filter((node) => node.mesh !== undefined && node.skin !== undefined);
  if (skinnedMeshNodes.length === 0) {
    throw new Error(`${path.basename(file)} has a skin but no node binds a mesh to it.`);
  }

  for (const node of skinnedMeshNodes) {
    if (!Number.isInteger(node.mesh) || !meshes[node.mesh]) {
      throw new Error(`${path.basename(file)} has a skinned node with an invalid mesh reference.`);
    }
    if (!Number.isInteger(node.skin) || !skins[node.skin]) {
      throw new Error(`${path.basename(file)} has a mesh node with an invalid skin reference.`);
    }
    for (const [primitiveIndex, primitive] of (meshes[node.mesh].primitives ?? []).entries()) {
      const attributes = primitive.attributes ?? {};
      const positionAccessor = accessors[attributes.POSITION];
      const jointsAccessor = accessors[attributes.JOINTS_0];
      const weightsAccessor = accessors[attributes.WEIGHTS_0];
      if (!positionAccessor || !jointsAccessor || !weightsAccessor) {
        throw new Error(`${path.basename(file)} skinned mesh primitive ${primitiveIndex} is missing POSITION, JOINTS_0 or WEIGHTS_0.`);
      }
      if (jointsAccessor.count !== positionAccessor.count || weightsAccessor.count !== positionAccessor.count) {
        throw new Error(`${path.basename(file)} skinned mesh primitive ${primitiveIndex} has mismatched vertex/skin attribute counts.`);
      }
    }
  }

  const animationCoverage = clips.map((clip) => {
    const targets = new Set();
    for (const channel of clip.channels ?? []) {
      const target = channel.target;
      if (!target || !Number.isInteger(target.node) || target.node < 0 || target.node >= nodes.length) {
        throw new Error(`${path.basename(file)} animation "${clip.name ?? 'unnamed'}" targets an invalid node.`);
      }
      if (!['translation', 'rotation', 'scale', 'weights'].includes(target.path)) {
        throw new Error(`${path.basename(file)} animation "${clip.name ?? 'unnamed'}" has unsupported target path "${target.path}".`);
      }
      if (jointIndices.includes(target.node)) targets.add(target.node);
    }
    return {
      name: clip.name ?? '',
      channels: (clip.channels ?? []).length,
      joints: targets.size,
    };
  });

  const minimumAnimatedJoints = Math.max(12, Math.ceil(jointIndices.length * 0.5));
  const requiredClips = [
    { label: 'walk', pattern: /walk/i },
    { label: 'run/sprint', pattern: /(run|sprint)/i },
  ];
  for (const requiredClip of requiredClips) {
    const coverage = animationCoverage.find((clip) => requiredClip.pattern.test(clip.name));
    if (!coverage || coverage.joints < minimumAnimatedJoints) {
      throw new Error(
        `${path.basename(file)} is missing a usable ${requiredClip.label} clip; expected at least ${minimumAnimatedJoints} animated skin joints, found ${coverage?.joints ?? 0}.`,
      );
    }
  }

  if (requireMeshopt) {
    const extensions = new Set([...(gltf.extensionsUsed ?? []), ...(gltf.extensionsRequired ?? [])]);
    if (!extensions.has('EXT_meshopt_compression')) {
      throw new Error(`${path.basename(file)} is not Meshopt-compressed.`);
    }
  }

  const triangleCount = meshes.reduce((total, mesh) => total + (mesh.primitives ?? []).reduce((meshTotal, primitive) => {
    if ((primitive.mode ?? 4) !== 4) return meshTotal;
    const accessor = primitive.indices === undefined
      ? accessors[primitive.attributes?.POSITION]
      : accessors[primitive.indices];
    return meshTotal + Math.floor((accessor?.count ?? 0) / 3);
  }, 0), 0);

  return {
    joints: jointIndices.length,
    clips: clipNames,
    animationCoverage,
    skinnedMeshCount: skinnedMeshNodes.length,
    meshCount: meshes.length,
    triangleCount,
    vertexCount: meshes.reduce((total, mesh) => total + (mesh.primitives ?? []).reduce((sum, primitive) => sum + (accessors[primitive.attributes?.POSITION]?.count ?? 0), 0), 0),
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
  console.error('Expected the canonical public/models/characters/volodka/volodka_lod0.glb or pass --source <file>.');
  process.exit(1);
}

mkdirSync(SOURCE_DIR, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });

const stagedSource = path.join(SOURCE_DIR, 'man-in-t-shirt-production.glb');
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
  console.log(`✓ Source rig: ${sourceInfo.joints} joints; ${sourceInfo.vertexCount.toLocaleString()} vertices; ${sourceInfo.triangleCount.toLocaleString()} triangles; ${sourceInfo.skinnedMeshCount} skinned mesh node(s); clips: ${sourceInfo.animationCoverage.map((clip) => `${clip.name} (${clip.joints}/${sourceInfo.joints} joints, ${clip.channels} channels)`).join(', ')}`);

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
  console.log('\nImport complete. LOD1/LOD2 reduce skinned geometry and texture resolution.');
  console.log('Canonical LOD0 is the adult CC0 Man in T-Shirt and Jeans hero. Meshopt LOD1/LOD2 stay unreferenced until runtime review.');
} finally {
  for (const file of temporary) {
    try { unlinkSync(file); } catch {}
  }
}
