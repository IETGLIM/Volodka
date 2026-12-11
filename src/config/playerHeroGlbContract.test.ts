import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const HERO_GLB_PATH = resolve(
  process.cwd(),
  'public/models/characters/volodka/volodka_lod0.glb',
);

const EXPECTED_HERO_JOINTS = [
  'Hips',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'LeftToeBase',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
  'RightToeBase',
  'Spine02',
  'Spine01',
  'Spine',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'neck',
  'Head',
  'head_end',
  'headfront',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
] as const;

function readGlbDocument() {
  const bytes = readFileSync(HERO_GLB_PATH);
  if (bytes.toString('ascii', 0, 4) !== 'glTF') {
    throw new Error('Canonical Volodka hero is not a binary GLB.');
  }
  if (bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) {
    throw new Error('Canonical Volodka hero has an invalid GLB 2.0 header.');
  }

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkLength = bytes.readUInt32LE(offset);
    const chunkType = bytes.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + chunkLength;
    if (chunkEnd > bytes.length) throw new Error('GLB chunk extends beyond the file.');
    if (chunkType === 0x4e4f534a) {
      return {
        bytes,
        document: JSON.parse(bytes.toString('utf8', chunkStart, chunkEnd).trim()) as {
          nodes: Array<{ name?: string; mesh?: number; skin?: number }>;
          skins: Array<{ joints: number[] }>;
          meshes: Array<{ primitives: Array<{ attributes: Record<string, number>; indices?: number; mode?: number }> }>;
          accessors: Array<{ count: number }>;
          animations: Array<{ name?: string; channels: Array<{ target: { node: number; path: string } }> }>;
          images: unknown[];
        },
      };
    }
    offset = chunkEnd;
  }

  throw new Error('GLB JSON chunk was not found.');
}

describe('canonical Volodka hero GLB', () => {
  const { bytes, document } = readGlbDocument();

  it('keeps one GLB 2.0 character asset at the canonical path', () => {
    expect(bytes.length).toBe(2_568_504);
    expect(document.skins).toHaveLength(1);
    expect(document.meshes).toHaveLength(1);
  });

  it('preserves the exact 24-joint gameplay skeleton contract', () => {
    const skin = document.skins[0];
    expect(skin.joints.map((index) => document.nodes[index]?.name)).toEqual(EXPECTED_HERO_JOINTS);
  });

  it('ships the grounded, low-polygon skinned mesh and three embedded textures', () => {
    const primitives = document.meshes.flatMap((mesh) => mesh.primitives);
    const vertexCount = primitives.reduce(
      (sum, primitive) => sum + document.accessors[primitive.attributes.POSITION].count,
      0,
    );
    const triangleCount = primitives.reduce((sum, primitive) => {
      if ((primitive.mode ?? 4) !== 4 || primitive.indices === undefined) return sum;
      return sum + document.accessors[primitive.indices].count / 3;
    }, 0);

    expect(vertexCount).toBe(26_258);
    expect(triangleCount).toBe(25_993);
    expect(document.images).toHaveLength(3);
    for (const primitive of primitives) {
      expect(primitive.attributes).toHaveProperty('JOINTS_0');
      expect(primitive.attributes).toHaveProperty('WEIGHTS_0');
    }
  });

  it('contains the full baked locomotion and interaction clip set', () => {
    const names = new Set(document.animations.map((animation) => animation.name));
    for (const name of [
      'idle',
      'walk',
      'jog',
      'sprint',
      'crouch',
      'crouch-idle',
      'interact',
      'chat',
      'turn',
    ]) {
      expect(names.has(name), `missing embedded animation: ${name}`).toBe(true);
    }

    const skinJoints = new Set(document.skins[0].joints);
    for (const animation of document.animations) {
      const animatedJoints = new Set(
        animation.channels
          .filter((channel) => skinJoints.has(channel.target.node))
          .map((channel) => channel.target.node),
      );
      expect(animatedJoints.size, animation.name).toBe(24);
    }
  });
});
