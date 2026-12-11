import { describe, expect, it } from 'vitest';
import { AnimationClip, AnimationMixer, Object3D } from 'three';
import { bindPlayerClipActions } from './playerLocomotionClips';

describe('bindPlayerClipActions', () => {
  it('binds the embedded sprint clip as the run action', () => {
    const root = new Object3D();
    const mixer = new AnimationMixer(root);
    const animations = [
      new AnimationClip('idle', 1, []),
      new AnimationClip('walk', 1, []),
      new AnimationClip('jog', 1, []),
      new AnimationClip('sprint', 1, []),
    ];
    const actions = Object.fromEntries(
      animations.map((clip) => [clip.name, mixer.clipAction(clip, root)]),
    );

    const bound = bindPlayerClipActions(mixer, actions, animations, root);
    expect(bound.idle?.getClip().name).toBe('idle');
    expect(bound.walk?.getClip().name).toBe('walk');
    expect(bound.run?.getClip().name).toBe('sprint');
  });

  it('keeps legacy run clips valid', () => {
    const root = new Object3D();
    const mixer = new AnimationMixer(root);
    const animations = [
      new AnimationClip('idle', 1, []),
      new AnimationClip('walk', 1, []),
      new AnimationClip('run', 1, []),
    ];
    const actions = Object.fromEntries(
      animations.map((clip) => [clip.name, mixer.clipAction(clip, root)]),
    );

    const bound = bindPlayerClipActions(mixer, actions, animations, root);
    expect(bound.run?.getClip().name).toBe('run');
  });
});
