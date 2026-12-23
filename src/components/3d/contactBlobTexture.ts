import { CanvasTexture, LinearFilter } from 'three';

let sharedBlobTexture: CanvasTexture | null = null;

/** Shared radial texture used by contact shadows and lamp light pools. */
export function getSharedBlobTexture(): CanvasTexture {
  if (sharedBlobTexture) return sharedBlobTexture;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(0,0,0,0.55)');
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  sharedBlobTexture = new CanvasTexture(canvas);
  sharedBlobTexture.minFilter = LinearFilter;
  sharedBlobTexture.magFilter = LinearFilter;
  sharedBlobTexture.generateMipmaps = false;
  return sharedBlobTexture;
}

/** Test-only reset for environments that need an isolated texture singleton. */
export function resetContactBlobTextureForTests(): void {
  sharedBlobTexture?.dispose();
  sharedBlobTexture = null;
}
