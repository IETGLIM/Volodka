#!/usr/bin/env node
/**
 * Build the canonical Volodka runtime hero from the project-supplied source GLB.
 *
 * The source is not served directly: the build creates one runtime GLB with
 * simplified skinned geometry, 512px textures and EXT_meshopt_compression.
 * The generated output is staged and fully validated before replacing the
 * previous runtime asset. The 24-joint rig and all embedded clips must survive.
 *
 * Skinned hero geometry uses Meshopt, never Draco.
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
const DEFAULT_SOURCE = path.join(ROOT, 'man-base-character-rigged.glb');
const WORK_DIR = path.join(ROOT, '.tmp-volodka-model');
const OUT_DIR = path.join(ROOT, 'public/models/characters/volodka');
const RUNTIME_OUTPUT = path.join(OUT_DIR, 'volodka_runtime.meshopt.glb');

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
  console.error('Expected the project-supplied root man-base-character-rigged.glb or pass --source <file>.');
  process.exit(1);
}

mkdirSync(WORK_DIR, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });

const stagedSource = path.join(WORK_DIR, 'man-base-character-rigged.source.glb');
const simplified = path.join(WORK_DIR, 'volodka.runtime.simplified.glb');
const resized = path.join(WORK_DIR, 'volodka.runtime.resized.glb');
const stagedRuntime = path.join(WORK_DIR, 'volodka_runtime.meshopt.staging.glb');
const temporary = [stagedSource, simplified, resized, stagedRuntime];

try {
  copyFileSync(source, stagedSource);

  const sourceGltf = readGlbJson(stagedSource);
  const sourceInfo = validateRig(stagedSource);
  if (sourceInfo.joints !== 24) {
    throw new Error(`The canonical player rig must contain exactly 24 joints; found ${sourceInfo.joints}.`);
  }
  console.log(`✓ Source rig: ${sourceInfo.joints} joints; ${sourceInfo.vertexCount.toLocaleString()} vertices; ${sourceInfo.triangleCount.toLocaleString()} triangles; clips: ${sourceInfo.animationCoverage.map((clip) => `${clip.name} (${clip.joints}/${sourceInfo.joints} joints)`).join(', ')}`);

  run(
    ['simplify', stagedSource, simplified, '--ratio', '0.5', '--error', '0.005'],
    'simplify hero geometry to ~50% while preserving skinning',
  );
  run(
    ['resize', simplified, resized, '--width', '512', '--height', '512'],
    'resize embedded hero textures to a 512px maximum',
  );
  run(
    ['meshopt', resized, stagedRuntime],
    'Meshopt-compress the runtime skinned hero',
  );

  const runtimeGltf = readGlbJson(stagedRuntime);
  const runtimeInfo = validateRig(stagedRuntime, { requireMeshopt: true });
  const sourceJoints = sourceGltf.skins[0].joints
    .map((index) => sourceGltf.nodes[index]?.name ?? `#${index}`);
  const runtimeJoints = runtimeGltf.skins[0].joints
    .map((index) => runtimeGltf.nodes[index]?.name ?? `#${index}`);
  if (JSON.stringify(runtimeJoints) !== JSON.stringify(sourceJoints)) {
    throw new Error('Runtime optimization changed the canonical skin joint order or names.');
  }
  const sourceCoverage = [...sourceInfo.animationCoverage]
    .sort((a, b) => a.name.localeCompare(b.name));
  const runtimeCoverage = [...runtimeInfo.animationCoverage]
    .sort((a, b) => a.name.localeCompare(b.name));
  if (JSON.stringify(runtimeCoverage) !== JSON.stringify(sourceCoverage)) {
    throw new Error('Runtime optimization did not preserve all embedded animation channels and joint coverage.');
  }
  const vertexReduction = 100 * (sourceInfo.vertexCount - runtimeInfo.vertexCount) / sourceInfo.vertexCount;
  const triangleReduction = 100 * (sourceInfo.triangleCount - runtimeInfo.triangleCount) / sourceInfo.triangleCount;
  if (vertexReduction < 20 || triangleReduction < 20) {
    throw new Error(`Runtime simplification was insufficient: vertices ${vertexReduction.toFixed(1)}%, triangles ${triangleReduction.toFixed(1)}% (minimum 20% each).`);
  }

  const outputBytes = statSync(stagedRuntime).size;
  const maxRuntimeBytes = 6 * 1024 * 1024;
  if (outputBytes > maxRuntimeBytes) {
    throw new Error(`Runtime hero exceeds the 6 MB budget (${(outputBytes / 1024 / 1024).toFixed(2)} MB). Reduce geometry or texture size before shipping.`);
  }

  // Promote only after the skin, animation, compression, reduction and size
  // contracts all pass. The previous tracked model remains available for rollback.
  copyFileSync(stagedRuntime, RUNTIME_OUTPUT);
  console.log(`✓ Runtime hero: ${runtimeInfo.joints} joints; ${runtimeInfo.vertexCount.toLocaleString()} vertices; ${runtimeInfo.triangleCount.toLocaleString()} triangles; ${runtimeInfo.extensions.join(', ')}`);
  console.log(`✓ ${path.relative(ROOT, RUNTIME_OUTPUT)} — ${(statSync(RUNTIME_OUTPUT).size / 1024 / 1024).toFixed(2)} MB`);
} finally {
  for (const file of temporary) {
    try { unlinkSync(file); } catch {}
  }
}
