/**
 * Mixamo / KayKit / Quaternius humanoid bone aliases.
 * Used when retargeting shipped animation clips onto Quaternius modular rigs.
 *
 * Keys are normalized (lowercase, no `mixamorig:` / separators).
 * Values are Quaternius destination bone names when present on the rig.
 */
export const MIXAMO_TO_QUATERNIUS_BONE_ALIASES: Readonly<Record<string, string>> = {
  // Classic Mixamo (with or without mixamorig: prefix — normalized away)
  hips: 'Hips',
  spine: 'Abdomen',
  spine1: 'Torso',
  spine2: 'Chest',
  neck: 'Neck',
  head: 'Head',
  leftshoulder: 'Shoulder.L',
  rightshoulder: 'Shoulder.R',
  leftarm: 'UpperArm.L',
  rightarm: 'UpperArm.R',
  leftforearm: 'LowerArm.L',
  rightforearm: 'LowerArm.R',
  lefthand: 'Wrist.L',
  righthand: 'Wrist.R',
  leftupleg: 'UpperLeg.L',
  rightupleg: 'UpperLeg.R',
  leftleg: 'LowerLeg.L',
  rightleg: 'LowerLeg.R',
  leftfoot: 'Foot.L',
  rightfoot: 'Foot.R',
  lefttoebase: 'PT.L',
  righttoebase: 'PT.R',

  // Clavicles + full Mixamo finger chains. Mapping finger roots to Wrist used
  // to drop most finger motion when a real hand track was also present, or
  // worse, rotate the whole wrist when it was absent.
  leftclavicle: 'Shoulder.L',
  rightclavicle: 'Shoulder.R',
  lefthandthumb1: 'Thumb1.L',
  lefthandthumb2: 'Thumb2.L',
  lefthandthumb3: 'Thumb3.L',
  righthandthumb1: 'Thumb1.R',
  righthandthumb2: 'Thumb2.R',
  righthandthumb3: 'Thumb3.R',
  lefthandindex1: 'Index1.L',
  lefthandindex2: 'Index2.L',
  lefthandindex3: 'Index3.L',
  righthandindex1: 'Index1.R',
  righthandindex2: 'Index2.R',
  righthandindex3: 'Index3.R',
  lefthandmiddle1: 'Middle1.L',
  lefthandmiddle2: 'Middle2.L',
  lefthandmiddle3: 'Middle3.L',
  righthandmiddle1: 'Middle1.R',
  righthandmiddle2: 'Middle2.R',
  righthandmiddle3: 'Middle3.R',
  lefthandring1: 'Ring1.L',
  lefthandring2: 'Ring2.L',
  lefthandring3: 'Ring3.L',
  righthandring1: 'Ring1.R',
  righthandring2: 'Ring2.R',
  righthandring3: 'Ring3.R',
  lefthandpinky1: 'Pinky1.L',
  lefthandpinky2: 'Pinky2.L',
  lefthandpinky3: 'Pinky3.L',
  righthandpinky1: 'Pinky1.R',
  righthandpinky2: 'Pinky2.R',
  righthandpinky3: 'Pinky3.R',

  // Reverse aliases for the AI3DGen man-base rig used by the Volodka hero.
  // Existing animation GLBs are authored on the Quaternius/Mixamo-style names
  // (Abdomen, UpperArm.L, Wrist.R, ...), while this rig exposes LeftArm,
  // LeftForeArm, LeftHand, Spine01, etc. Without these aliases almost every
  // imported clip is filtered down to a partial/static pose.
  body: 'Hips',
  abdomen: 'Spine',
  torso: 'Spine01',
  chest: 'Spine02',
  'shoulder.l': 'LeftShoulder',
  'shoulder.r': 'RightShoulder',
  'upperarm.l': 'LeftArm',
  'upperarm.r': 'RightArm',
  'lowerarm.l': 'LeftForeArm',
  'lowerarm.r': 'RightForeArm',
  'wrist.l': 'LeftHand',
  'wrist.r': 'RightHand',
  'upperleg.l': 'LeftUpLeg',
  'upperleg.r': 'RightUpLeg',
  'lowerleg.l': 'LeftLeg',
  'lowerleg.r': 'RightLeg',
  'foot.l': 'LeftFoot',
  'foot.r': 'RightFoot',
  'pt.l': 'LeftToeBase',
  'pt.r': 'RightToeBase',
  root: 'Armature',

  // Underscore Mixamo variants
  left_arm: 'UpperArm.L',
  right_arm: 'UpperArm.R',
  left_forearm: 'LowerArm.L',
  right_forearm: 'LowerArm.R',
  left_hand: 'Wrist.L',
  right_hand: 'Wrist.R',
  left_up_leg: 'UpperLeg.L',
  right_up_leg: 'UpperLeg.R',
  left_leg: 'LowerLeg.L',
  right_leg: 'LowerLeg.R',
  left_foot: 'Foot.L',
  right_foot: 'Foot.R',

  // KayKit / UAL slot leftovers on sleeping clip (dotted + flattened)
  'hand.l': 'Wrist.L',
  'hand.r': 'Wrist.R',
  handl: 'Wrist.L',
  handr: 'Wrist.R',
  'handslot.l': 'Wrist.L',
  'handslot.r': 'Wrist.R',
  handslotl: 'Wrist.L',
  handslotr: 'Wrist.R',
  rig_medium: 'CharacterArmature',
  rigmedium: 'CharacterArmature',
};

/** Normalize bone names for alias lookup.
 * GLTFLoader sanitizes side separators in node names (e.g. UpperArm.L → UpperArm_L).
 * Treat a trailing _L/_R exactly like the authored .L/.R aliases.
 */
export function normalizeBoneAliasKey(boneName: string): string {
  // Three.js PropertyBinding.sanitizeNodeName removes reserved punctuation;
  // some GLTF tracks therefore arrive as UpperArmL, while other exporters
  // preserve UpperArm.L or UpperArm_L. Canonicalize known side-qualified
  // joints only — never interpret the final "r" in LeftShoulder as a side.
  const compact = boneName
    .trim()
    .replace(/^mixamorig:?/i, '')
    .replace(/\s+/g, '')
    .toLowerCase()
    .replace(/[._]/g, '');
  const sideQualified = compact.match(/^(upperarm|lowerarm|shoulder|wrist|upperleg|lowerleg|foot|pt|hand|handslot)([lr])$/);
  return sideQualified ? `${sideQualified[1]}.${sideQualified[2]}` : compact;
}

/** Additional aliases used by the bundled KayKit sleep clip and AI3DGen armature. */
const AI3DGEN_BONE_FALLBACKS: Readonly<Record<string, string>> = {
  hips: 'Hips',
  spine: 'Spine',
  spine1: 'Spine01',
  spine2: 'Spine02',
  neck: 'neck',
  head: 'Head',
  leftshoulder: 'LeftShoulder',
  rightshoulder: 'RightShoulder',
  leftclavicle: 'LeftShoulder',
  rightclavicle: 'RightShoulder',
  leftarm: 'LeftArm',
  rightarm: 'RightArm',
  leftforearm: 'LeftForeArm',
  rightforearm: 'RightForeArm',
  lefthand: 'LeftHand',
  righthand: 'RightHand',
  leftupleg: 'LeftUpLeg',
  rightupleg: 'RightUpLeg',
  leftleg: 'LeftLeg',
  rightleg: 'RightLeg',
  leftfoot: 'LeftFoot',
  rightfoot: 'RightFoot',
  lefttoebase: 'LeftToeBase',
  righttoebase: 'RightToeBase',
  handl: 'LeftHand',
  handr: 'RightHand',
  handslotl: 'LeftHand',
  handslotr: 'RightHand',
  rigmedium: 'Armature',
};

/**
 * Resolve a source track bone name to a destination skeleton bone, or null if none.
 * Prefers exact match on the destination, then alias map, then case-insensitive match.
 * Quaternius modular `_rigs` use undotted sides (`ShoulderL`); classic packs use `Shoulder.L`.
 */
export function resolveDestinationBoneName(
  sourceBone: string,
  destinationBones: ReadonlySet<string>,
): string | null {
  if (destinationBones.has(sourceBone)) return sourceBone;

  const alias = MIXAMO_TO_QUATERNIUS_BONE_ALIASES[normalizeBoneAliasKey(sourceBone)];
  const dottedKey = sourceBone.trim().toLowerCase();
  const dottedAlias = MIXAMO_TO_QUATERNIUS_BONE_ALIASES[dottedKey];
  const destinationByLowercase = new Map<string, string>();
  for (const destination of destinationBones) {
    const key = destination.toLowerCase();
    if (!destinationByLowercase.has(key)) destinationByLowercase.set(key, destination);
  }

  // Prefer exact alias spelling, then case-insensitive alias resolution. The
  // AI3DGen export names its neck joint "neck", while Mixamo aliases resolve
  // to "Neck"; without this second pass the neck animation silently vanished.
  for (const candidate of expandQuaterniusBoneCandidates(alias ?? dottedAlias ?? null)) {
    if (destinationBones.has(candidate)) return candidate;
    const caseInsensitiveMatch = destinationByLowercase.get(candidate.toLowerCase());
    if (caseInsensitiveMatch) return caseInsensitiveMatch;
  }

  // A few bundled clips use KayKit's hand slots / Rig_Medium naming. Prefer
  // the classic Quaternius aliases above, then fall back to the AI3DGen rig.
  const fallbackKey = normalizeBoneAliasKey(sourceBone).replace(/[._]/g, '');
  const ai3dgenFallback = AI3DGEN_BONE_FALLBACKS[fallbackKey];
  if (ai3dgenFallback && destinationBones.has(ai3dgenFallback)) return ai3dgenFallback;

  // Also try expanding the raw source name (already-Quaternius tracks on mixed clips).
  for (const candidate of expandQuaterniusBoneCandidates(sourceBone)) {
    if (destinationBones.has(candidate)) return candidate;
    const caseInsensitiveMatch = destinationByLowercase.get(candidate.toLowerCase());
    if (caseInsensitiveMatch) return caseInsensitiveMatch;
  }

  return destinationByLowercase.get(sourceBone.toLowerCase()) ?? null;
}

/** `Shoulder.L` ↔ `ShoulderL`, `PT.L` ↔ `PTL` for modular vs classic Quaternius. */
export function expandQuaterniusBoneCandidates(name: string | null): string[] {
  if (!name) return [];
  const out: string[] = [name];
  if (name.includes('.')) {
    out.push(name.replace(/\./g, ''));
  } else {
    const side = name.match(/^(.*?)([LR])$/);
    if (side && side[1] && side[1].length > 0) {
      out.push(`${side[1]}.${side[2]}`);
    }
  }
  return out;
}
