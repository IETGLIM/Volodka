/* ─── Volodka RPG – filter AnimationClip tracks to bones that exist in the target skeleton ─── */

import { AnimationClip, Object3D, Quaternion, Vector3 } from 'three';
import { normalizeBoneAliasKey, resolveDestinationBoneName } from './mixamoQuaterniusBoneMap';

/**
 * Collect the names of all named Object3D nodes under `root` (including root
 * itself). Used to filter AnimationClip tracks whose target node names do not
 * exist in the destination rig — a common case when retargeting Mixamo clips
 * (which target a Mixamo skeleton: `handl`, `handr`, `handslotl`,
 * `handslotr`, `Rig_Medium`, etc.) onto a Quaternius-style skeleton that
 * uses different bone names.
 *
 * Without this filter, three.js logs a `PropertyBinding: No target
 * node found for track: <name>.<property>` warning per orphan track and
 * silently drops the track. Filtering upfront silences the warnings and
 * avoids the wasted binding-resolution work per frame.
 */
export function collectNodeNames(root: Object3D): Set<string> {
  const names = new Set<string>();
  root.traverse((node) => {
    if (node.name) names.add(node.name);
  });
  return names;
}

const TRACK_PROPERTY_SUFFIX =
  /\.(position|quaternion|scale|morphTargetInfluences(?:\[\d+\])?)$/i;

function splitTrackName(trackName: string): { nodeName: string; property: string } | null {
  const propMatch = TRACK_PROPERTY_SUFFIX.exec(trackName);
  if (propMatch && propMatch.index > 0) {
    return {
      nodeName: trackName.substring(0, propMatch.index),
      property: trackName.substring(propMatch.index + 1),
    };
  }
  const dotIndex = trackName.indexOf('.');
  if (dotIndex === -1) return null;
  return {
    nodeName: trackName.substring(0, dotIndex),
    property: trackName.substring(dotIndex + 1),
  };
}

/**
 * Rename Mixamo / KayKit track bones onto Quaternius destination names when the
 * destination bone exists. Skips a remap when the destination bone already has
 * a track for the same property (avoids double-driving Wrist from hand.l + Wrist).
 * Returns the original clip when nothing changes.
 */
export function remapClipTracksToSkeleton(
  clip: AnimationClip,
  root: Object3D,
): AnimationClip {
  const nodeNames = collectNodeNames(root);
  const occupied = new Set<string>();
  for (const track of clip.tracks) {
    const parts = splitTrackName(track.name);
    if (!parts) continue;
    if (nodeNames.has(parts.nodeName)) {
      occupied.add(`${parts.nodeName}.${parts.property.toLowerCase()}`);
    }
  }

  let changed = false;
  const remapped = clip.tracks.map((track) => {
    const parts = splitTrackName(track.name);
    if (!parts) return track;
    if (nodeNames.has(parts.nodeName)) return track;

    const dest = resolveDestinationBoneName(parts.nodeName, nodeNames);
    if (!dest || dest === parts.nodeName) return track;

    const occKey = `${dest}.${parts.property.toLowerCase()}`;
    if (occupied.has(occKey)) return track;

    occupied.add(occKey);
    changed = true;
    const next = track.clone();
    next.name = `${dest}.${parts.property}`;
    return next;
  });

  if (!changed) return clip;
  return new AnimationClip(clip.name, clip.duration, remapped, clip.blendMode);
}

/**
 * Return a new AnimationClip with only the tracks whose target node exists
 * in `root`. If no tracks are filtered out, the original clip is returned
 * unchanged (no clone).
 *
 * Track name format is `<nodeName>.<propertyName>` or `<nodeName>.<subnodeName>.<propertyName>`
 * (morph target tracks). The node name is the first `.`-delimited segment.
 */
export function filterClipTracksToExistingNodes(
  clip: AnimationClip,
  root: Object3D,
): AnimationClip {
  const nodeNames = collectNodeNames(root);
  // Track names look like "Hips.position" or "Hips.quaternion" or
  // "Head.morphTargetInfluences[0]". The node name is the first segment.
  const keptTracks = clip.tracks.filter((track) => {
    const parts = splitTrackName(track.name);
    if (!parts) return true; // unknown format — keep
    return nodeNames.has(parts.nodeName);
  });

  if (keptTracks.length === clip.tracks.length) {
    return clip; // nothing filtered — no need to clone
  }

  return new AnimationClip(
    clip.name,
    clip.duration,
    keptTracks,
    clip.blendMode,
  );
}

function findSourceAnimationNode(root: Object3D, name: string): Object3D | undefined {
  const exact = root.getObjectByName(name);
  if (exact) return exact;

  const normalized = normalizeBoneAliasKey(name);
  let match: Object3D | undefined;
  root.traverse((node) => {
    if (!match && normalizeBoneAliasKey(node.name) === normalized) match = node;
  });
  return match;
}

/**
 * Retarget local animation deltas from the source GLTF rest pose onto the
 * destination skeleton's rest pose.
 *
 * Mixamo exports commonly put a -90° coordinate-conversion node above Hips
 * and author translations in metres. The shipped Volodka rig has no matching
 * animated Root bone and stores its skeleton below an Armature scaled by 0.01.
 * Name-only remapping therefore applies the source Root rotation to the whole
 * character and writes metre translations into centimetre-local bone space.
 *
 * This converts position deltas through source/target parent world matrices
 * and rotation deltas through source/target bind orientations. Container nodes
 * such as Armature are never treated as animated bones.
 */
export function retargetClipTracksToSkeleton(
  clip: AnimationClip,
  sourceRoot: Object3D,
  targetRoot: Object3D,
): AnimationClip {
  sourceRoot.updateWorldMatrix(true, true);
  targetRoot.updateWorldMatrix(true, true);

  const targetNames = collectNodeNames(targetRoot);
  const occupied = new Set<string>();
  let changed = false;

  const tracks = clip.tracks.map((track) => {
    const parts = splitTrackName(track.name);
    if (!parts) return track;

    const targetName = targetNames.has(parts.nodeName)
      ? parts.nodeName
      : resolveDestinationBoneName(parts.nodeName, targetNames);
    if (!targetName) return track;

    const targetNode = targetRoot.getObjectByName(targetName);
    if (!targetNode) return track;

    const property = parts.property.toLowerCase();
    const isTransformTrack = property === 'position' || property === 'quaternion' || property === 'scale';

    // The destination must be a real skin joint. A name collision with a
    // container such as Armature must never become a playable transform.
    if ((targetNode as Object3D & { isBone?: boolean }).isBone !== true) {
      if (isTransformTrack) changed = true;
      return isTransformTrack ? null : track;
    }

    const key = `${targetName}.${property}`;
    if (occupied.has(key)) {
      // Keep the first authored channel for a destination bone/property.
      // Returning an aliased source track here could leave a second binding
      // alive when the source and target happen to share the same name.
      if (isTransformTrack) changed = true;
      return isTransformTrack ? null : track;
    }

    if (!isTransformTrack) return track;

    const valueSize = track.getValueSize();
    const expectedValueSize = property === 'quaternion' ? 4 : 3;
    const sourceNode = findSourceAnimationNode(sourceRoot, parts.nodeName);
    if (!sourceNode?.parent || !targetNode.parent) {
      // There is no mathematically valid source→target bind conversion without
      // both parent transforms. Drop the channel rather than applying source
      // metres/axes directly to a differently-scaled target skeleton.
      changed = true;
      return null;
    }

    // Never rename raw source-space CUBICSPLINE values onto a destination bone.
    // glTF CUBICSPLINE stores in-tangent/value/out-tangent per key, so its
    // valueSize is 3× the regular transform size and needs a dedicated
    // tangent-aware retargeter. Dropping that unsupported channel is safer
    // than silently applying source bind-space values to the target skeleton.
    if (isTransformTrack && (
      valueSize !== expectedValueSize ||
      track.values.length !== track.times.length * expectedValueSize
    )) {
      changed = true;
      return null;
    }

    if (!isTransformTrack) return track;

    const next = track.clone();
    next.name = targetName + '.' + parts.property;
    const values = next.values;

    if (property === 'position') {
      const sourceBindWorld = sourceNode.getWorldPosition(new Vector3());
      const targetBindWorld = targetNode.getWorldPosition(new Vector3());
      const targetParentInverse = targetNode.parent.matrixWorld.clone().invert();

      for (let i = 0; i < values.length; i += 3) {
        const sourceAnimatedWorld = new Vector3(values[i], values[i + 1], values[i + 2])
          .applyMatrix4(sourceNode.parent.matrixWorld);
        const targetAnimatedWorld = targetBindWorld.clone()
          .add(sourceAnimatedWorld.sub(sourceBindWorld));
        const targetLocal = targetAnimatedWorld.applyMatrix4(targetParentInverse);
        values[i] = targetLocal.x;
        values[i + 1] = targetLocal.y;
        values[i + 2] = targetLocal.z;
      }
      changed = true;
    } else if (property === 'quaternion') {
      const sourceParentWorld = sourceNode.parent.getWorldQuaternion(new Quaternion());
      const targetParentWorld = targetNode.parent.getWorldQuaternion(new Quaternion());
      const sourceBindWorld = sourceParentWorld.clone().multiply(sourceNode.quaternion);
      const targetBindWorld = targetParentWorld.clone().multiply(targetNode.quaternion);
      const sourceBindWorldInverse = sourceBindWorld.clone().invert();
      const targetParentWorldInverse = targetParentWorld.clone().invert();

      for (let i = 0; i < values.length; i += 4) {
        const sourceAnimatedLocal = new Quaternion(values[i], values[i + 1], values[i + 2], values[i + 3]);
        const sourceAnimatedWorld = sourceParentWorld.clone().multiply(sourceAnimatedLocal);
        const bindRelativeDelta = sourceBindWorldInverse.clone().multiply(sourceAnimatedWorld);
        const targetAnimatedWorld = targetBindWorld.clone().multiply(bindRelativeDelta);
        const targetLocal = targetParentWorldInverse.clone().multiply(targetAnimatedWorld).normalize();
        values[i] = targetLocal.x;
        values[i + 1] = targetLocal.y;
        values[i + 2] = targetLocal.z;
        values[i + 3] = targetLocal.w;
      }
      changed = true;
    } else if (property === 'scale') {
      for (let i = 0; i < values.length; i += 3) {
        values[i] = Math.abs(sourceNode.scale.x) > 1e-8
          ? targetNode.scale.x * values[i] / sourceNode.scale.x
          : targetNode.scale.x;
        values[i + 1] = Math.abs(sourceNode.scale.y) > 1e-8
          ? targetNode.scale.y * values[i + 1] / sourceNode.scale.y
          : targetNode.scale.y;
        values[i + 2] = Math.abs(sourceNode.scale.z) > 1e-8
          ? targetNode.scale.z * values[i + 2] / sourceNode.scale.z
          : targetNode.scale.z;
      }
      changed = true;
    }

    occupied.add(key);
    return next;
  }).filter((track): track is AnimationClip['tracks'][number] => track !== null);

  return changed
    ? new AnimationClip(clip.name, clip.duration, tracks, clip.blendMode)
    : clip;
}

const ROOT_BONE_NAMES = new Set([
  'hips',
  'body', // Quaternius locomotion root on idle/walk/talk interim clips
  'mixamorighips',
  'mixamorig:hips',
  'root',
  'armature',
  'characterarmature',
  'rig_medium',
]);

/**
 * Make root-bone translation in-place so locomotion is driven by the capsule /
 * patrol mover rather than doubled by the clip. Horizontal values stay fixed
 * at the first frame, while vertical hip motion is preserved for gait bounce,
 * sitting, kneeling and sleeping poses.
 */
export function stripRootTranslationTracks(clip: AnimationClip): AnimationClip {
  let changed = false;
  const tracks = clip.tracks.map((track) => {
    const parts = splitTrackName(track.name);
    if (!parts) return track;
    const nodeName = parts.nodeName.replace(/\s+/g, '').toLowerCase();
    const prop = parts.property.toLowerCase();
    if (
      !ROOT_BONE_NAMES.has(nodeName) ||
      !prop.startsWith('position') ||
      track.getValueSize() !== 3 ||
      track.values.length < 3
    ) {
      return track;
    }

    const firstX = track.values[0];
    const firstZ = track.values[2];
    let hasHorizontalMotion = false;
    for (let index = 0; index < track.values.length; index += 3) {
      if (track.values[index] !== firstX || track.values[index + 2] !== firstZ) {
        hasHorizontalMotion = true;
        break;
      }
    }
    if (!hasHorizontalMotion) return track;

    const next = track.clone();
    for (let index = 0; index < next.values.length; index += 3) {
      next.values[index] = firstX;
      next.values[index + 2] = firstZ;
    }
    changed = true;
    return next;
  });

  if (!changed) return clip;

  return new AnimationClip(clip.name, clip.duration, tracks, clip.blendMode);
}
