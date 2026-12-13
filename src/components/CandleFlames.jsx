import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const FLAME_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uWind;
  varying float vHeight;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    vec3 pos = position;

    // Height normalized 0 (base at wick) -> 1 (tip)
    float h = clamp((pos.y + 0.5), 0.0, 1.0);
    vHeight = h;

    // Teardrop taper: fuller belly near bottom, graceful pointed tip
    float profile = sin(pow(h, 0.55) * 3.14159265);
    pos.xz *= mix(0.28, 1.18, profile);

    // Natural organic flicker & wind sway increasing toward the tip
    float swayX = sin(uTime * 7.5 + uSeed * 4.3 + h * 4.0) * 0.045 * h * h;
    float swayZ = cos(uTime * 6.2 + uSeed * 6.1 + h * 3.5) * 0.035 * h * h;

    // Breath gust bends the flame backward (-Z) and adds turbulent flutter
    float gustBend = uWind * (0.42 * h * h + sin(uTime * 28.0 + uSeed) * 0.14 * h);
    pos.x += swayX * (1.0 + uWind * 2.2);
    pos.z += swayZ - gustBend;
    pos.y *= (1.0 - uWind * 0.25);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vViewNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);

    gl_Position = projectionMatrix * mvPos;
  }
`;

const FLAME_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uIntensity;
  varying float vHeight;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    float h = clamp(vHeight, 0.0, 1.0);
    float facing = max(dot(normalize(vViewNormal), normalize(vViewDir)), 0.0);
    float core = pow(facing, 1.25);

    // Color zones: cool blue-violet base -> luminous white-gold core -> warm amber tip
    vec3 blueBase = vec3(0.28, 0.48, 1.0);
    vec3 whiteCore = vec3(1.0, 0.98, 0.86);
    vec3 amberMid = vec3(1.0, 0.68, 0.18);
    vec3 orangeTip = vec3(0.95, 0.34, 0.05);

    vec3 col = mix(blueBase, whiteCore, smoothstep(0.05, 0.30, h));
    col = mix(col, amberMid, smoothstep(0.32, 0.72, h));
    col = mix(col, orangeTip, smoothstep(0.68, 0.98, h));
    col = mix(col, whiteCore, core * 0.45 * (1.0 - h * 0.6));

    float flicker = 0.88 + 0.12 * sin(uTime * 19.0 + uSeed * 9.0);
    float alpha = core * smoothstep(0.0, 0.1, h) * smoothstep(1.0, 0.76, h);

    gl_FragColor = vec4(col * 2.7 * flicker * uIntensity, alpha * uIntensity);
  }
`;

/**
 * Rising soft smoke wisp emitted right after a candle extinguishes.
 */
function SmokeWisp({ active, position }) {
  const puffsRef = useRef([]);
  const elapsedRef = useRef(0);
  const puffConfigs = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => ({
        delay: i * 0.14,
        driftX: (Math.sin(i * 2.4) * 0.12),
        driftZ: (Math.cos(i * 1.9) * 0.1),
        speed: 0.48 + (i % 3) * 0.08,
      })),
    []
  );

  useEffect(() => {
    if (active) {
      elapsedRef.current = 0;
    }
  }, [active]);

  useFrame((_, delta) => {
    if (!active) return;
    elapsedRef.current += delta;
    const t = elapsedRef.current;

    puffsRef.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const cfg = puffConfigs[idx];
      const localT = t - cfg.delay;
      if (localT <= 0 || localT > 3.8) {
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      const progress = localT / 3.8;
      mesh.position.set(
        Math.sin(localT * 2.5 + idx) * 0.045 + cfg.driftX * progress,
        localT * cfg.speed,
        Math.cos(localT * 2.1 + idx) * 0.035 + cfg.driftZ * progress
      );
      const s = 0.025 + progress * 0.13;
      mesh.scale.setScalar(s);
      if (mesh.material) {
        mesh.material.opacity = Math.sin(progress * Math.PI) * 0.24;
      }
    });
  });

  if (!active) return null;

  return (
    <group position={position}>
      {puffConfigs.map((_, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            puffsRef.current[idx] = el;
          }}
          visible={false}
        >
          <sphereGeometry args={[1, 8, 8]} />
          <meshBasicMaterial color="#d8d4cf" transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function SingleCandleFlame({
  position,
  seed,
  lit,
  windStrength,
  withPointLight = false,
}) {
  const flameMeshRef = useRef();
  const haloRef = useRef();
  const lightRef = useRef();
  const intensityRef = useRef(lit ? 1 : 0);
  const [showSmoke, setShowSmoke] = useState(false);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSeed: { value: seed },
      uWind: { value: 0 },
      uIntensity: { value: 1 },
    }),
    [seed]
  );

  useEffect(() => {
    if (!lit) {
      setShowSmoke(true);
    } else {
      setShowSmoke(false);
    }
  }, [lit]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const targetIntensity = lit ? 1 : 0;
    intensityRef.current = THREE.MathUtils.lerp(
      intensityRef.current,
      targetIntensity,
      Math.min(1, delta * (lit ? 6 : 11))
    );

    const flicker = 0.88 + 0.12 * Math.sin(t * 14.5 + seed * 7.1) * Math.cos(t * 9.3 + seed);
    uniforms.uTime.value = t;
    uniforms.uWind.value = THREE.MathUtils.lerp(uniforms.uWind.value, windStrength, Math.min(1, delta * 9));
    uniforms.uIntensity.value = intensityRef.current;

    if (flameMeshRef.current) {
      flameMeshRef.current.visible = intensityRef.current > 0.02;
    }

    if (haloRef.current) {
      haloRef.current.visible = intensityRef.current > 0.02;
      haloRef.current.scale.setScalar((0.18 + windStrength * 0.04) * flicker);
      haloRef.current.material.opacity = 0.34 * intensityRef.current * flicker;
    }

    if (lightRef.current) {
      lightRef.current.intensity = 1.6 * intensityRef.current * flicker;
    }
  });

  // Note: CandleFlames mounts inside CakeModel (which has scale 0.26),
  // so sizes here are in cake-local coordinates (1 unit ≈ 0.26 world units).
  return (
    <group position={position}>
      {/* Animated volumetric teardrop flame */}
      <mesh ref={flameMeshRef} position={[0, 0.16, 0]} scale={[0.092, 0.35, 0.092]}>
        <sphereGeometry args={[0.5, 16, 16]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={uniforms}
          vertexShader={FLAME_VERTEX_SHADER}
          fragmentShader={FLAME_FRAGMENT_SHADER}
          toneMapped={false}
        />
      </mesh>

      {/* Soft warm corona halo around the flame */}
      <mesh ref={haloRef} position={[0, 0.13, 0]}>
        <sphereGeometry args={[0.6, 12, 12]} />
        <meshBasicMaterial
          color="#ffb95a"
          transparent
          opacity={0.34}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Subtle warm point light casting candle glow onto buttercream & roses */}
      {withPointLight && (
        <pointLight
          ref={lightRef}
          position={[0, 0.18, 0]}
          color="#ffaa42"
          intensity={1.6}
          distance={2.8}
          decay={2}
        />
      )}

      {/* Gentle rising smoke ribbon when extinguished */}
      <SmokeWisp active={showSmoke} position={[0, 0.03, 0]} />
    </group>
  );
}

export default function CandleFlames({
  candleTips = [],
  litStates = [true, true, true, true, true],
  windStrength = 0,
}) {
  if (!candleTips.length) return null;

  return (
    <group name="CandleFlamesGroup">
      {candleTips.map((tip, index) => (
        <SingleCandleFlame
          key={tip.id}
          position={tip.position}
          seed={index * 2.17 + 0.5}
          lit={litStates[index] ?? true}
          windStrength={windStrength}
          withPointLight={index === 0 || index === 2 || index === 3}
        />
      ))}
    </group>
  );
}
