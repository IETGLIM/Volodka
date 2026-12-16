import { useRef } from 'react';
import { Mesh } from 'three';
import { useFrameTick } from '@/engine/frame/useFrameTick';
import { useGameStore } from '@/store/gameStore';

function BathroomDrip() {
  const ref = useRef<Mesh>(null);
  useFrameTick('misc', ({ state }) => {
    if (!ref.current) return;
    const phase = (state.clock.elapsedTime * 0.36) % 1;
    const fallWindow = 0.16;
    if (phase < fallWindow) {
      const progress = Math.min(phase / fallWindow, 1);
      ref.current.position.y = 1.02 - progress * 0.72;
      ref.current.scale.y = 1 + (1 - progress) * 0.3;
      ref.current.visible = true;
    } else {
      // Let the sink rest between drops; reset while hidden for the next fall.
      ref.current.position.y = 1.02;
      ref.current.scale.y = 1;
      ref.current.visible = false;
    }
  });
  return (
    <mesh ref={ref} position={[1.65, 1.02, -2.7]}>
      <sphereGeometry args={[0.035, 10, 8]} />
      <meshBasicMaterial color="#a9d8e6" transparent opacity={0.9} />
    </mesh>
  );
}

/** Compact apartment bathroom, built from lightweight procedural geometry. */
export function HomeBathroomVisual() {
  const tapFixed = useGameStore((s) => Boolean(s.playerState.flags.bathroom_tap_fixed));
  return (
    <group name="home-bathroom">
      <mesh rotation-x={-Math.PI / 2} position-y={0.006} receiveShadow>
        <planeGeometry args={[6, 6]} />
        <meshStandardMaterial color="#777f80" roughness={0.82} />
      </mesh>
      {[-2, -1, 0, 1, 2].map((x) => (
        <mesh key={`tile-x-${x}`} rotation-x={-Math.PI / 2} position={[x, 0.008, 0]}>
          <planeGeometry args={[0.012, 6]} />
          <meshStandardMaterial color="#505b60" roughness={1} />
        </mesh>
      ))}
      {[-2, -1, 0, 1, 2].map((z) => (
        <mesh key={`tile-z-${z}`} rotation-x={-Math.PI / 2} position={[0, 0.009, z]}>
          <planeGeometry args={[6, 0.012]} />
          <meshStandardMaterial color="#505b60" roughness={1} />
        </mesh>
      ))}

      {/* Shell walls with a genuine opening to the corridor on the left. */}
      <mesh position={[-2.96, 1.5, -1.8]} receiveShadow>
        <boxGeometry args={[0.08, 3, 2.4]} />
        <meshStandardMaterial color="#b4afa4" roughness={0.96} />
      </mesh>
      <mesh position={[-2.96, 1.5, 1.8]} receiveShadow>
        <boxGeometry args={[0.08, 3, 2.4]} />
        <meshStandardMaterial color="#b4afa4" roughness={0.96} />
      </mesh>
      <mesh position={[2.96, 1.5, 0]} receiveShadow>
        <boxGeometry args={[0.08, 3, 6]} />
        <meshStandardMaterial color="#aaa69d" roughness={0.96} />
      </mesh>
      <mesh position={[0, 1.5, -2.96]} receiveShadow>
        <boxGeometry args={[6, 3, 0.08]} />
        <meshStandardMaterial color="#b7b1a6" roughness={0.96} />
      </mesh>
      <mesh position={[0, 1.5, 2.96]} receiveShadow>
        <boxGeometry args={[6, 3, 0.08]} />
        <meshStandardMaterial color="#a7a29a" roughness={0.96} />
      </mesh>

      {/* Aged blue-grey tiled wainscot. */}
      <mesh position={[2.9, 0.57, 0]}>
        <boxGeometry args={[0.025, 1.1, 6]} />
        <meshStandardMaterial color="#77888a" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.57, -2.9]}>
        <boxGeometry args={[6, 1.1, 0.025]} />
        <meshStandardMaterial color="#718186" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.57, 2.9]}>
        <boxGeometry args={[6, 1.1, 0.025]} />
        <meshStandardMaterial color="#697d82" roughness={0.8} />
      </mesh>

      {/* Worn timber trim around the passage. */}
      <mesh position={[-2.88, 1.05, -0.57]} castShadow>
        <boxGeometry args={[0.16, 2.1, 0.09]} />
        <meshStandardMaterial color="#57483d" roughness={0.9} />
      </mesh>
      <mesh position={[-2.88, 1.05, 0.57]} castShadow>
        <boxGeometry args={[0.16, 2.1, 0.09]} />
        <meshStandardMaterial color="#57483d" roughness={0.9} />
      </mesh>
      <mesh position={[-2.88, 2.1, 0]} castShadow>
        <boxGeometry args={[0.16, 0.12, 1.2]} />
        <meshStandardMaterial color="#57483d" roughness={0.9} />
      </mesh>

      <mesh position={[0, 2.98, 0]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[6, 6]} />
        <meshStandardMaterial color="#8f8c83" roughness={1} />
      </mesh>
      <mesh position={[0.1, 2.88, -0.25]}>
        <boxGeometry args={[0.9, 0.05, 0.24]} />
        <meshStandardMaterial color="#d3d0c4" emissive="#d4c7a6" emissiveIntensity={0.55} />
      </mesh>

      {/* Sink cabinet, enamel basin and old brass faucet. */}
      <group position={[1.55, 0, -2.32]}>
        <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.35, 0.84, 0.78]} />
          <meshStandardMaterial color="#7a6252" roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.86, 0]} castShadow>
          <boxGeometry args={[1.48, 0.1, 0.86]} />
          <meshStandardMaterial color="#c6c7bd" roughness={0.42} />
        </mesh>
        <mesh position={[0, 0.925, 0.04]}>
          <boxGeometry args={[0.8, 0.025, 0.48]} />
          <meshStandardMaterial color="#e0e1d8" roughness={0.3} />
        </mesh>
        <mesh position={[0.1, 0.98, -0.28]}>
          <cylinderGeometry args={[0.045, 0.055, 0.12, 12]} />
          <meshStandardMaterial color="#8a7652" metalness={0.68} roughness={0.34} />
        </mesh>
        <mesh position={[0.1, 1.04, -0.18]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.025, 0.025, 0.22, 10]} />
          <meshStandardMaterial color="#9b865e" metalness={0.72} roughness={0.3} />
        </mesh>
      </group>

      {/* Tarnished mirror and frame above the sink. */}
      <group position={[1.55, 1.68, -2.88]}>
        <mesh castShadow>
          <boxGeometry args={[0.92, 1.22, 0.08]} />
          <meshStandardMaterial color="#4d4036" roughness={0.92} />
        </mesh>
        <mesh position={[0, 0, 0.046]}>
          <planeGeometry args={[0.76, 1.04]} />
          <meshStandardMaterial color="#71858b" metalness={0.42} roughness={0.22} />
        </mesh>
      </group>

      {!tapFixed && (
        <>
          <BathroomDrip />
          <mesh rotation-x={-Math.PI / 2} position={[1.55, 0.014, -2.32]}>
            <circleGeometry args={[0.38, 28]} />
            <meshStandardMaterial color="#526f78" transparent opacity={0.24} roughness={0.24} />
          </mesh>
        </>
      )}

      {/* Toilet and cistern. */}
      <group position={[-1.55, 0, -1.72]}>
        <mesh position={[0, 0.38, 0.04]} castShadow>
          <cylinderGeometry args={[0.3, 0.34, 0.72, 18]} />
          <meshStandardMaterial color="#d5d4cb" roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.78, -0.29]} castShadow>
          <boxGeometry args={[0.58, 0.68, 0.24]} />
          <meshStandardMaterial color="#d2d1c8" roughness={0.32} />
        </mesh>
      </group>

      {/* Old washing machine with round front hatch. */}
      <group position={[-1.55, 0, 1.62]}>
        <mesh position={[0, 0.5, 0]} castShadow>
          <boxGeometry args={[0.92, 1.0, 0.88]} />
          <meshStandardMaterial color="#b7b6ac" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.55, 0.451]}>
          <torusGeometry args={[0.29, 0.055, 10, 24]} />
          <meshStandardMaterial color="#7c8585" metalness={0.45} roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.55, 0.445]}>
          <circleGeometry args={[0.255, 24]} />
          <meshStandardMaterial color="#26343a" metalness={0.3} roughness={0.28} />
        </mesh>
      </group>

      {/* Enamel bathtub, wall cabinet and hanging towel. */}
      <group position={[1.55, 0, 1.38]}>
        <mesh position={[0, 0.3, 0]} castShadow>
          <boxGeometry args={[1.64, 0.58, 2.24]} />
          <meshStandardMaterial color="#c5c6bd" roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.6, 0]}>
          <boxGeometry args={[1.42, 0.035, 2.02]} />
          <meshStandardMaterial color="#e0e0d7" roughness={0.24} />
        </mesh>
      </group>
      <group position={[-0.05, 1.75, -2.88]}>
        <mesh castShadow>
          <boxGeometry args={[0.72, 0.62, 0.22]} />
          <meshStandardMaterial color="#786655" roughness={0.86} />
        </mesh>
        <mesh position={[0, 0, 0.12]}>
          <boxGeometry args={[0.58, 0.48, 0.025]} />
          <meshStandardMaterial color="#9a8874" roughness={0.9} />
        </mesh>
      </group>
      <mesh position={[0.2, 0.22, 2.42]} castShadow>
        <boxGeometry args={[0.6, 0.42, 0.5]} />
        <meshStandardMaterial color="#65777b" roughness={0.88} />
      </mesh>
    </group>
  );
}
