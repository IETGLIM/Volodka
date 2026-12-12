import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  filterClipTracksToExistingNodes,
  remapClipTracksToSkeleton,
  retargetClipTracksToSkeleton,
  stripRootTranslationTracks,
} from './filterClipTracks';
import {
  normalizeBoneAliasKey,
  resolveDestinationBoneName,
} from './mixamoQuaterniusBoneMap';

function bone(name: string): THREE.Bone {
  const b = new THREE.Bone();
  b.name = name;
  return b;
}

function quaterniusRoot(): THREE.Object3D {
  const root = new THREE.Object3D();
  root.name = 'Scene';
  for (const name of [
    'CharacterArmature',
    'Hips',
    'Body',
    'Wrist.L',
    'Wrist.R',
    'UpperArm.L',
    'UpperArm.R',
  ]) {
    root.add(bone(name));
  }
  return root;
}

describe('mixamoQuaterniusBoneMap', () => {
  it('normalizes Mixamo prefixes', () => {
    expect(normalizeBoneAliasKey('mixamorig:LeftArm')).toBe('leftarm');
    expect(normalizeBoneAliasKey('mixamorigHips')).toBe('hips');
    expect(normalizeBoneAliasKey('hand.l')).toBe('hand.l');
  });

  it('normalizes GLTFLoader-sanitized underscore side names to dotted bone aliases', () => {
    expect(normalizeBoneAliasKey('UpperArm_L')).toBe('upperarm.l');
    expect(normalizeBoneAliasKey('UpperArmL')).toBe('upperarm.l');
    expect(normalizeBoneAliasKey('mixamorig:LeftShoulder')).toBe('leftshoulder');
    expect(normalizeBoneAliasKey('LowerArm_R')).toBe('lowerarm.r');
    expect(normalizeBoneAliasKey('mixamorig:Shoulder_L')).toBe('shoulder.l');
    expect(normalizeBoneAliasKey('ShoulderL')).toBe('shoulder.l');

    const dest = new Set([
      'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm',
      'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand',
      'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg',
      'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase',
    ]);
    expect(resolveDestinationBoneName('Shoulder_L', dest)).toBe('LeftShoulder');
    expect(resolveDestinationBoneName('ShoulderL', dest)).toBe('LeftShoulder');
    expect(resolveDestinationBoneName('Shoulder_R', dest)).toBe('RightShoulder');
    expect(resolveDestinationBoneName('UpperArm_L', dest)).toBe('LeftArm');
    expect(resolveDestinationBoneName('UpperArmL', dest)).toBe('LeftArm');
    expect(resolveDestinationBoneName('LowerArm_R', dest)).toBe('RightForeArm');
    expect(resolveDestinationBoneName('Wrist_L', dest)).toBe('LeftHand');
    expect(resolveDestinationBoneName('UpperLeg_R', dest)).toBe('RightUpLeg');
    expect(resolveDestinationBoneName('LowerLeg_L', dest)).toBe('LeftLeg');
    expect(resolveDestinationBoneName('Foot_R', dest)).toBe('RightFoot');
    expect(resolveDestinationBoneName('PT_L', dest)).toBe('LeftToeBase');
  });

  it('resolves Mixamo and KayKit aliases onto Quaternius bones', () => {
    const dest = new Set(['Hips', 'UpperArm.L', 'Wrist.L', 'CharacterArmature']);
    expect(resolveDestinationBoneName('mixamorig:LeftArm', dest)).toBe('UpperArm.L');
    expect(resolveDestinationBoneName('hand.l', dest)).toBe('Wrist.L');
    expect(resolveDestinationBoneName('Rig_Medium', dest)).toBe('CharacterArmature');
    expect(resolveDestinationBoneName('UnknownBone', dest)).toBeNull();
  });

  it('resolves existing animation-pack bones onto the AI3DGen hero rig', () => {
    const dest = new Set([
      'Armature', 'Hips', 'Spine', 'Spine01', 'Spine02',
      'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm',
      'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'neck',
      'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg',
      'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase',
    ]);
    expect(resolveDestinationBoneName('mixamorig:Neck', dest)).toBe('neck');
    expect(resolveDestinationBoneName('mixamorig:LeftArm', dest)).toBe('LeftArm');
    expect(resolveDestinationBoneName('mixamorig:Spine', dest)).toBe('Spine');
    expect(resolveDestinationBoneName('Root', dest)).toBe('Armature');
    expect(resolveDestinationBoneName('Abdomen', dest)).toBe('Spine');
    expect(resolveDestinationBoneName('Torso', dest)).toBe('Spine01');
    expect(resolveDestinationBoneName('Chest', dest)).toBe('Spine02');
    expect(resolveDestinationBoneName('UpperArm.L', dest)).toBe('LeftArm');
    expect(resolveDestinationBoneName('LowerArm.R', dest)).toBe('RightForeArm');
    expect(resolveDestinationBoneName('Wrist.L', dest)).toBe('LeftHand');
    expect(resolveDestinationBoneName('UpperLeg.R', dest)).toBe('RightUpLeg');
    expect(resolveDestinationBoneName('LowerLeg.L', dest)).toBe('LeftLeg');
    expect(resolveDestinationBoneName('Foot.R', dest)).toBe('RightFoot');
    expect(resolveDestinationBoneName('PT.L', dest)).toBe('LeftToeBase');
    expect(resolveDestinationBoneName('hand.l', dest)).toBe('LeftHand');
    expect(resolveDestinationBoneName('handslot.r', dest)).toBe('RightHand');
    expect(resolveDestinationBoneName('Rig_Medium', dest)).toBe('Armature');
  });

  it('resolves Mixamo aliases onto undotted modular _rigs bones', () => {
    const dest = new Set([
      'Hips',
      'UpperArmL',
      'WristL',
      'ShoulderL',
      'FootL',
      'PTL',
      'CharacterArmature',
    ]);
    expect(resolveDestinationBoneName('mixamorig:LeftArm', dest)).toBe('UpperArmL');
    expect(resolveDestinationBoneName('mixamorig:LeftShoulder', dest)).toBe('ShoulderL');
    expect(resolveDestinationBoneName('hand.l', dest)).toBe('WristL');
    expect(resolveDestinationBoneName('LeftFoot', dest)).toBe('FootL');
    expect(resolveDestinationBoneName('LeftToeBase', dest)).toBe('PTL');
  });

  it('maps Mixamo finger chains to matching Quaternius fingers, not wrists', () => {
    const dest = new Set(['Wrist.L', 'Index1.L', 'Thumb3R']);
    expect(resolveDestinationBoneName('mixamorig:LeftHandIndex1', dest)).toBe('Index1.L');
    expect(resolveDestinationBoneName('mixamorig:RightHandThumb3', dest)).toBe('Thumb3R');
  });
});


describe('remapClipTracksToSkeleton', () => {
  it('remaps KayKit hand.l onto Wrist.L when Wrist has no conflicting track', () => {
    const root = quaterniusRoot();
    const hand = new THREE.QuaternionKeyframeTrack(
      'hand.l.quaternion',
      [0, 1],
      [0, 0, 0, 1, 0, 0, 0, 1],
    );
    const clip = new THREE.AnimationClip('sleeping', 1, [hand]);
    const remapped = remapClipTracksToSkeleton(clip, root);
    expect(remapped.tracks.map((t) => t.name)).toEqual(['Wrist.L.quaternion']);
  });

  it('does not overwrite an existing Wrist.L track', () => {
    const root = quaterniusRoot();
    const wrist = new THREE.QuaternionKeyframeTrack(
      'Wrist.L.quaternion',
      [0, 1],
      [0, 0, 0, 1, 0, 0, 0, 1],
    );
    const hand = new THREE.QuaternionKeyframeTrack(
      'hand.l.quaternion',
      [0, 1],
      [0, 0.1, 0, 0.9, 0, 0.1, 0, 0.9],
    );
    const clip = new THREE.AnimationClip('sleeping', 1, [wrist, hand]);
    const remapped = remapClipTracksToSkeleton(clip, root);
    expect(remapped.tracks.map((t) => t.name)).toEqual([
      'Wrist.L.quaternion',
      'hand.l.quaternion',
    ]);
    const filtered = filterClipTracksToExistingNodes(remapped, root);
    expect(filtered.tracks.map((t) => t.name)).toEqual(['Wrist.L.quaternion']);
  });

  it('retargets Quaternius animation tracks to the AI3DGen hero skeleton', () => {
    const root = new THREE.Object3D();
    for (const name of [
      'Armature', 'Hips', 'Spine', 'Spine01', 'Spine02',
      'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm',
      'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand',
      'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg',
      'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase',
    ]) root.add(bone(name));

    const tracks = [
      'Abdomen', 'Torso', 'Chest', 'Shoulder.L', 'UpperArm.L',
      'LowerArm.L', 'Wrist.L', 'UpperLeg.R', 'LowerLeg.R', 'Foot.R', 'PT.L',
    ].map((name) => new THREE.QuaternionKeyframeTrack(
      `${name}.quaternion`,
      [0, 1],
      [0, 0, 0, 1, 0, 0, 0, 1],
    ));
    const clip = new THREE.AnimationClip('walking', 1, tracks);
    const remapped = remapClipTracksToSkeleton(clip, root);
    const filtered = filterClipTracksToExistingNodes(remapped, root);
    expect(filtered.tracks.map((track) => track.name)).toEqual([
      'Spine.quaternion', 'Spine01.quaternion', 'Spine02.quaternion',
      'LeftShoulder.quaternion', 'LeftArm.quaternion', 'LeftForeArm.quaternion',
      'LeftHand.quaternion', 'RightUpLeg.quaternion', 'RightLeg.quaternion',
      'RightFoot.quaternion', 'LeftToeBase.quaternion',
    ]);
  });

  it('remaps classic Mixamo LeftArm onto UpperArm.L', () => {
    const root = quaterniusRoot();
    const arm = new THREE.QuaternionKeyframeTrack(
      'mixamorig:LeftArm.quaternion',
      [0, 1],
      [0, 0, 0, 1, 0, 0, 0, 1],
    );
    const clip = new THREE.AnimationClip('talking', 1, [arm]);
    const remapped = remapClipTracksToSkeleton(clip, root);
    expect(remapped.tracks[0]?.name).toBe('UpperArm.L.quaternion');
  });
});

describe('retargetClipTracksToSkeleton', () => {
  it('drops exact-name transform tracks when the source bind parent is missing', () => {
    const source = new THREE.Object3D();
    source.name = 'Hips'; // root-level source node has no parent bind transform

    const target = new THREE.Object3D();
    const armature = new THREE.Object3D();
    armature.name = 'Armature';
    armature.scale.setScalar(0.01);
    target.add(armature);
    armature.add(bone('Hips'));

    const clip = new THREE.AnimationClip('missing-source-bind', 1, [
      new THREE.VectorKeyframeTrack('Hips.position', [0, 1], [0, 0, 0, 1, 0, 0]),
    ]);
    const retargeted = retargetClipTracksToSkeleton(clip, source, target);

    expect(retargeted).not.toBe(clip);
    expect(retargeted.tracks).toHaveLength(0);
  });

  it('drops unsupported cubic-spline bone transforms instead of renaming raw source-space values', () => {
    const source = new THREE.Object3D();
    const sourceRoot = new THREE.Object3D();
    sourceRoot.name = 'Root';
    source.add(sourceRoot);
    sourceRoot.add(bone('Hips'));

    const target = new THREE.Object3D();
    const targetRoot = new THREE.Object3D();
    targetRoot.name = 'Armature';
    targetRoot.scale.setScalar(0.01);
    target.add(targetRoot);
    targetRoot.add(bone('Hips'));

    const cubicSplinePosition = new THREE.KeyframeTrack(
      'mixamorig:Hips.position',
      [0, 1],
      new Array(18).fill(0),
    );
    expect(cubicSplinePosition.getValueSize()).toBe(9);
    const clip = new THREE.AnimationClip('cubic-spline', 1, [cubicSplinePosition]);

    const retargeted = retargetClipTracksToSkeleton(clip, source, target);

    expect(retargeted).not.toBe(clip);
    expect(retargeted.tracks).toHaveLength(0);
  });
  it('removes the source Root container rotation and preserves the seated bind pose', () => {
    const source = new THREE.Object3D();
    const sourceRoot = bone('Root');
    sourceRoot.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    source.add(sourceRoot);
    const sourceHips = bone('Hips');
    sourceHips.position.set(0, 0.0501, 0.9167);
    sourceHips.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.82);
    sourceRoot.add(sourceHips);

    const target = new THREE.Object3D();
    const armature = new THREE.Object3D();
    armature.name = 'Armature';
    armature.scale.setScalar(0.01);
    target.add(armature);
    const targetHips = bone('Hips');
    targetHips.position.set(-0.3839894, 98.06272, -4.465733);
    armature.add(targetHips);

    source.updateWorldMatrix(true, true);
    target.updateWorldMatrix(true, true);

    const rootRotation = new THREE.QuaternionKeyframeTrack(
      'Root.quaternion',
      [0, 1],
      [
        sourceRoot.quaternion.x, sourceRoot.quaternion.y, sourceRoot.quaternion.z, sourceRoot.quaternion.w,
        sourceRoot.quaternion.x, sourceRoot.quaternion.y, sourceRoot.quaternion.z, sourceRoot.quaternion.w,
      ],
    );
    const hipsPosition = new THREE.VectorKeyframeTrack(
      'mixamorig:Hips.position',
      [0, 1],
      [0.0027939714, 0.3314985931, 0.5415391922, 0.0027939714, 0.3314985931, 0.5415391922],
    );
    const hipsRotation = new THREE.QuaternionKeyframeTrack(
      'mixamorig:Hips.quaternion',
      [0, 1],
      [
        sourceHips.quaternion.x, sourceHips.quaternion.y, sourceHips.quaternion.z, sourceHips.quaternion.w,
        sourceHips.quaternion.x, sourceHips.quaternion.y, sourceHips.quaternion.z, sourceHips.quaternion.w,
      ],
    );

    const clip = new THREE.AnimationClip('sitting', 1, [rootRotation, hipsPosition, hipsRotation]);
    const retargeted = retargetClipTracksToSkeleton(clip, source, target);
    const compatible = stripRootTranslationTracks(filterClipTracksToExistingNodes(retargeted, target));

    expect(compatible.tracks.map((track) => track.name)).toEqual([
      'Hips.position',
      'Hips.quaternion',
    ]);

    const positionValues = Array.from(compatible.tracks[0]!.values);
    // sitting.glb starts in its seated pose. Root rotation converts the
    // source Y/Z axes and Armature scale 0.01 converts metres to local cm.
    // Both keys stay on the chair after the in-place root-motion pass.
    // Match the shipped hero's measured Hips bind X (-0.3839894 cm in
    // Armature space); the retargeted source delta brings the pelvis to -0.10 cm.
    expect(positionValues[0]).toBeCloseTo(-0.10, 1);
    expect(positionValues[1]).toBeCloseTo(60.55, 1);
    expect(positionValues[2]).toBeCloseTo(-32.61, 1);
    expect(positionValues[3]).toBeCloseTo(-0.10, 1);
    expect(positionValues[4]).toBeCloseTo(60.55, 1);
    expect(positionValues[5]).toBeCloseTo(-32.61, 1);

    const rotationValues = Array.from(compatible.tracks[1]!.values);
    expect(rotationValues[0]).toBeCloseTo(targetHips.quaternion.x, 4);
    expect(rotationValues[1]).toBeCloseTo(targetHips.quaternion.y, 4);
    expect(rotationValues[2]).toBeCloseTo(targetHips.quaternion.z, 4);
    expect(rotationValues[3]).toBeCloseTo(targetHips.quaternion.w, 4);
  });
});

describe('stripRootTranslationTracks', () => {
  it('removes horizontal Hips motion while preserving vertical pose motion', () => {
    const pos = new THREE.VectorKeyframeTrack('Hips.position', [0, 1], [0, 1, 0, 0.1, 0.8, 0.2]);
    const quat = new THREE.QuaternionKeyframeTrack(
      'Hips.quaternion',
      [0, 1],
      [0, 0, 0, 1, 0, 0, 0, 1],
    );
    const arm = new THREE.QuaternionKeyframeTrack(
      'LeftArm.quaternion',
      [0, 1],
      [0, 0, 0, 1, 0, 0, 0, 1],
    );
    const clip = new THREE.AnimationClip('walking', 1, [pos, quat, arm]);
    const stripped = stripRootTranslationTracks(clip);
    expect(stripped.tracks.map((t) => t.name)).toEqual([
      'Hips.position',
      'Hips.quaternion',
      'LeftArm.quaternion',
    ]);
    // FIX S13-15: use toBeCloseTo per-element — GLB float32 buffer gives
    // 0.800000011920929 instead of exact 0.8. Strict toEqual fails on float32 precision.
    const vals = Array.from(stripped.tracks[0]?.values ?? []);
    expect(vals.length).toBe(6);
    expect(vals[0]).toBeCloseTo(0, 5);
    expect(vals[1]).toBeCloseTo(1, 5);
    expect(vals[2]).toBeCloseTo(0, 5);
    expect(vals[3]).toBeCloseTo(0, 5);
    expect(vals[4]).toBeCloseTo(0.8, 5);
    expect(vals[5]).toBeCloseTo(0, 5);
  });

  it('makes Quaternius Body.position root translation in-place', () => {
    const pos = new THREE.VectorKeyframeTrack('Body.position', [0, 1], [0, 0, 0, 0.2, 0, 0]);
    const quat = new THREE.QuaternionKeyframeTrack(
      'Body.quaternion',
      [0, 1],
      [0, 0, 0, 1, 0, 0, 0, 1],
    );
    const clip = new THREE.AnimationClip('idle', 1, [pos, quat]);
    const stripped = stripRootTranslationTracks(clip);
    expect(stripped.tracks.map((t) => t.name)).toEqual([
      'Body.position',
      'Body.quaternion',
    ]);
    expect(Array.from(stripped.tracks[0]?.values ?? [])).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('returns same clip when no root translation present', () => {
    const quat = new THREE.QuaternionKeyframeTrack(
      'Hips.quaternion',
      [0, 1],
      [0, 0, 0, 1, 0, 0, 0, 1],
    );
    const clip = new THREE.AnimationClip('idle', 1, [quat]);
    expect(stripRootTranslationTracks(clip)).toBe(clip);
  });
});
