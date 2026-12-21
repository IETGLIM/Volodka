import { afterEach, describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three';
import { resolveCameraCollision } from './cinematicCamera';
import {
  enableCameraCollisionLayer,
  registerCameraCollisionProxy,
  unregisterCameraCollisionProxy,
} from './cameraCollisionLayers';

let collisionProxy: Mesh | null = null;

afterEach(() => {
  if (!collisionProxy) return;
  unregisterCameraCollisionProxy(collisionProxy);
  collisionProxy.geometry.dispose();
  const materials = Array.isArray(collisionProxy.material)
    ? collisionProxy.material
    : [collisionProxy.material];
  materials.forEach((material) => material.dispose());
  collisionProxy = null;
});

describe('resolveCameraCollision', () => {
  it('keeps the camera at the wall margin instead of halving the remaining distance', () => {
    collisionProxy = new Mesh(
      new BoxGeometry(4, 4, 0.2),
      new MeshBasicMaterial({ side: DoubleSide }),
    );
    collisionProxy.position.set(0, 0, 2);
    collisionProxy.updateMatrixWorld(true);
    enableCameraCollisionLayer(collisionProxy);
    registerCameraCollisionProxy(collisionProxy);

    const resolved = resolveCameraCollision(
      new Raycaster(),
      [],
      new Vector3(0, 0, 0),
      new Vector3(0, 0, 4),
      0.25,
      new Vector3(),
    );

    // The wall's near face is at z=1.9; a 0.25m margin gives z=1.65.
    expect(resolved.z).toBeCloseTo(1.65, 4);
  });

  it('pulls the camera back when its desired position is already inside a wall', () => {
    collisionProxy = new Mesh(
      new BoxGeometry(4, 4, 0.2),
      new MeshBasicMaterial({ side: DoubleSide }),
    );
    collisionProxy.position.set(0, 0, 2);
    collisionProxy.updateMatrixWorld(true);
    enableCameraCollisionLayer(collisionProxy);
    registerCameraCollisionProxy(collisionProxy);

    const resolved = resolveCameraCollision(
      new Raycaster(),
      [],
      new Vector3(0, 0, 0),
      new Vector3(0, 0, 2),
      0.25,
      new Vector3(),
    );

    // The reverse ray begins inside the wall at z=2. The near face is z=1.9;
    // a 0.25m margin must recover the camera to z=1.65, not leave it embedded.
    expect(resolved.z).toBeCloseTo(1.65, 4);
  });

  it('leaves the desired camera position unchanged when the path is clear', () => {
    const desiredPosition = new Vector3(1, 2, 4);
    const resolved = resolveCameraCollision(
      new Raycaster(),
      [],
      new Vector3(0, 1, 0),
      desiredPosition,
    );

    expect(resolved.toArray()).toEqual(desiredPosition.toArray());
  });
});
