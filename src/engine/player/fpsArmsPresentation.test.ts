import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  FPS_METER_FULL_BODY_MIN_EXTENT_M,
  FPS_PROCEDURAL_RIG_SCALE,
  FULL_BODY_INTERIM_MIN_HEIGHT_UNITS,
  resolveFpsArmsPresentation,
  resolveFpsArmClipName,
  rigHasTorsoBones,
} from './fpsArmsPresentation';

function boxMesh(width: number, height: number, depth: number, y = height / 2): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth));
  mesh.position.y = y;
  return mesh;
}

describe('resolveFpsArmsPresentation', () => {
  it('uses procedural fingers at 0.012 and glbScale 1 for meter-normalized Soldier interim', () => {
    const root = new THREE.Group();
    root.name = 'Character';
    root.scale.setScalar(0.01);
    // Soldier's source geometry is centimetre-scale; root 0.01 normalization yields ~1.84 m.
    root.add(boxMesh(184, 44, 183));
    const hips = new THREE.Bone();
    hips.name = 'mixamorig:Hips';
    root.add(hips);

    const result = resolveFpsArmsPresentation(root);

    expect(result.proceduralOnly).toBe(true);
    expect(result.glbScale).toBe(1);
    expect(result.fingerScale).toBe(FPS_PROCEDURAL_RIG_SCALE);
    expect(rigHasTorsoBones(root)).toBe(true);
  });

  it('uses legacy 0.012 glbScale for raw 100+ unit exports', () => {
    const root = new THREE.Group();
    root.add(boxMesh(90, FULL_BODY_INTERIM_MIN_HEIGHT_UNITS + 90, 40));

    const result = resolveFpsArmsPresentation(root);

    expect(result.proceduralOnly).toBe(true);
    expect(result.glbScale).toBe(FPS_PROCEDURAL_RIG_SCALE);
    expect(result.fingerScale).toBe(FPS_PROCEDURAL_RIG_SCALE);
  });

  it('shows meter-scale dedicated arms at glbScale 1 when finger meshes exist', () => {
    const root = new THREE.Group();
    for (const name of ['left_index', 'left_thumb', 'right_index', 'right_thumb']) {
      const mesh = boxMesh(0.04, 0.08, 0.02);
      mesh.name = name;
      root.add(mesh);
    }

    const result = resolveFpsArmsPresentation(root);

    expect(result.proceduralOnly).toBe(false);
    expect(result.glbScale).toBe(1);
    expect(result.fingerScale).toBe(FPS_PROCEDURAL_RIG_SCALE);
  });

  it('shows a dedicated compact arm rig even when fingers share one mesh', () => {
    const root = new THREE.Group();
    root.add(boxMesh(0.35, 0.12, 0.25));

    const result = resolveFpsArmsPresentation(root);

    expect(result.proceduralOnly).toBe(false);
    expect(result.glbScale).toBe(1);
    expect(Math.max(0.35, 0.12, 0.25)).toBeLessThan(FPS_METER_FULL_BODY_MIN_EXTENT_M);
  });

  it('accepts the 52-bone dedicated arms rig even though its span exceeds 1.4m', () => {
    const root = new THREE.Group();
    root.add(boxMesh(1.68, 0.49, 0.18));
    for (const name of ['upper_arm.L', 'forearm.L', 'hand.L', 'upper_arm.R', 'forearm.R', 'hand.R']) {
      const bone = new THREE.Bone();
      bone.name = name;
      root.add(bone);
    }

    const result = resolveFpsArmsPresentation(root);

    expect(result.proceduralOnly).toBe(false);
    expect(result.glbScale).toBe(1);
    expect(rigHasTorsoBones(root)).toBe(false);
  });
});

describe('resolveFpsArmClipName', () => {
  it('prefers the requested right-hand clip when left-hand clips appear first', () => {
    const names = ['Jab.L', 'Jab.R', 'Push.L', 'Push.R', 'Grab.L', 'Grab.R'];

    expect(resolveFpsArmClipName(names, 'Jab.R', /jab/i)).toBe('Jab.R');
    expect(resolveFpsArmClipName(names, 'Push.R', /push/i)).toBe('Push.R');
    expect(resolveFpsArmClipName(names, 'Grab.R', /grab/i)).toBe('Grab.R');
  });

  it('falls back to the available side when the preferred clip is absent', () => {
    expect(resolveFpsArmClipName(['Jab.L'], 'Jab.R', /jab/i)).toBe('Jab.L');
    expect(resolveFpsArmClipName([], 'Jab.R', /jab/i)).toBeNull();
  });
});
