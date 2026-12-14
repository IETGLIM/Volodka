import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AnimationClip, Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  filterClipTracksToExistingNodes,
  retargetClipTracksToSkeleton,
  stripRootTranslationTracks,
} from './filterClipTracks';

const HERO_GLB = resolve(process.cwd(), 'man-base-character-rigged.glb');
const SITTING_GLB = resolve(process.cwd(), 'public/models/animations/sitting.glb');

async function loadGltf(file: string): Promise<{ scene: Group; animations: AnimationClip[] }> {
  const bytes = readFileSync(file);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  return new Promise((resolveGltf, reject) => {
    loader.parse(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
      (gltf) => resolveGltf(gltf),
      reject,
    );
  });
}

describe('production sitting clip → canonical Volodka rig', () => {
  it('retargets the shipped Mixamo/UAL sitting GLB into the real 24-joint hero skeleton', async () => {
    const [source, target] = await Promise.all([
      loadGltf(SITTING_GLB),
      loadGltf(HERO_GLB),
    ]);
    const sourceClip = source.animations.find((clip) => clip.name.toLowerCase() === 'sitting');
    expect(sourceClip, 'the shipped sitting.glb must expose its authored sitting clip').toBeDefined();
    if (!sourceClip) return;

    source.scene.updateWorldMatrix(true, true);
    target.scene.updateWorldMatrix(true, true);

    const sourceTrackNodeNames = [...new Set(
      sourceClip.tracks.map((track) => track.name.replace(/\.(position|quaternion|scale)$/i, '')),
    )].filter((name) => /shoulder|arm|wrist|hand|leg|foot|toe/i.test(name)).sort();
    const sourceSceneNodeNames: string[] = [];
    source.scene.traverse((node) => {
      if (/shoulder|arm|wrist|hand|leg|foot|toe/i.test(node.name)) {
        sourceSceneNodeNames.push(node.name);
      }
    });
    const targetBoneNames = new Set<string>();
    target.scene.traverse((node) => {
      if ((node as typeof node & { isBone?: boolean }).isBone) targetBoneNames.add(node.name);
    });
    const retargeted = retargetClipTracksToSkeleton(sourceClip, source.scene, target.scene);
    const compatible = stripRootTranslationTracks(
      filterClipTracksToExistingNodes(retargeted, target.scene),
    );
    const names = new Set(compatible.tracks.map((track) => track.name));

    expect(compatible).not.toBe(sourceClip);
    expect(compatible.duration).toBeCloseTo(sourceClip.duration, 3);
    expect(
      compatible.tracks.length,
      JSON.stringify({
        retargetedTracks: [...names].sort(),
        sourceTrackNodeNames,
        sourceSceneNodeNames: sourceSceneNodeNames.sort(),
        targetBoneNames: [...targetBoneNames].sort(),
      }),
    ).toBeGreaterThanOrEqual(45);
    for (const track of [
      'Hips.position',
      'Hips.quaternion',
      'Spine.quaternion',
      'Spine01.quaternion',
      'Spine02.quaternion',
      'LeftShoulder.quaternion',
      'RightShoulder.quaternion',
      'LeftArm.quaternion',
      'RightArm.quaternion',
      'LeftForeArm.quaternion',
      'RightForeArm.quaternion',
      'LeftHand.quaternion',
      'RightHand.quaternion',
      'LeftUpLeg.quaternion',
      'RightUpLeg.quaternion',
      'LeftLeg.quaternion',
      'RightLeg.quaternion',
      'LeftFoot.quaternion',
      'RightFoot.quaternion',
      'Head.quaternion',
    ]) {
      expect(names.has(track), `missing production retarget track: ${track}`).toBe(true);
    }

    // Root is a coordinate-conversion node, not a hero joint. It must never
    // land on the target Armature container or rotate the whole character.
    expect([...names].some((name) => name.startsWith('Armature.'))).toBe(false);
    expect([...names].some((name) => name.startsWith('Root.'))).toBe(false);

    const hipsPosition = compatible.tracks.find((track) => track.name === 'Hips.position');
    expect(hipsPosition).toBeDefined();
    if (!hipsPosition) return;
    const values = Array.from(hipsPosition.values);
    expect(values).toHaveLength(hipsPosition.times.length * 3);
    expect(values.every(Number.isFinite)).toBe(true);

    // The target rig has a refreshed bind pose. Keep the seated pelvis within
    // a plausible local height band and ensure stripped root motion cannot
    // drift the chair anchor across the animation.
    expect(values[1]).toBeGreaterThan(40);
    expect(values[1]).toBeLessThan(90);
    for (let index = 0; index < values.length; index += 3) {
      expect(Number.isFinite(values[index])).toBe(true);
      expect(Number.isFinite(values[index + 1])).toBe(true);
      expect(Number.isFinite(values[index + 2])).toBe(true);
      if (index > 0) {
        expect(values[index]).toBeCloseTo(values[0]!, 5);
        expect(values[index + 2]).toBeCloseTo(values[2]!, 5);
      }
    }

    const hips = target.scene.getObjectByName('Hips');
    const hipsRotation = compatible.tracks.find((track) => track.name === 'Hips.quaternion');
    expect(hips).toBeDefined();
    expect(hipsRotation).toBeDefined();
    if (!hips || !hipsRotation) return;
    const quaternionValues = Array.from(hipsRotation.values);
    expect(quaternionValues[0]).toBeCloseTo(hips.quaternion.x, 4);
    expect(quaternionValues[1]).toBeCloseTo(hips.quaternion.y, 4);
    expect(quaternionValues[2]).toBeCloseTo(hips.quaternion.z, 4);
    expect(quaternionValues[3]).toBeCloseTo(hips.quaternion.w, 4);
  });
});
