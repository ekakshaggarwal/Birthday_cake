import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';

/**
 * Soft, warm golden-hour lighting & reflections calibrated to `garden-bg.png`:
 * - Upper-left golden sun casts soft grounded shadows onto the marble tabletop.
 * - Balanced warm front & side wrap lights keep ivory buttercream luminous and creamy.
 * - Warm marble/cream hemisphere bounce prevents muddy grey-green underside shading.
 */
export default function GardenLighting({ twilightTarget = 0.08, candlesLitCount = 5 }) {
  const { scene } = useThree();
  const twilightRef = useRef(twilightTarget);

  const sunLightRef = useRef();
  const keyFillRef = useRef();
  const sideFillRef = useRef();
  const hemiLightRef = useRef();
  const candleBounceRef = useRef();

  const sunGolden = new THREE.Color('#ffd8a4');
  const sunEvening = new THREE.Color('#c8c2e2');

  useFrame((_, delta) => {
    twilightRef.current = THREE.MathUtils.lerp(
      twilightRef.current,
      twilightTarget,
      Math.min(1, delta * 1.1)
    );
    const tw = twilightRef.current;

    scene.environmentIntensity = THREE.MathUtils.lerp(0.95, 0.65, tw);

    if (sunLightRef.current) {
      sunLightRef.current.intensity = THREE.MathUtils.lerp(1.85, 0.95, tw);
      sunLightRef.current.color.copy(sunGolden).lerp(sunEvening, tw);
    }

    if (keyFillRef.current) {
      keyFillRef.current.intensity = THREE.MathUtils.lerp(1.45, 0.98, tw);
    }

    if (sideFillRef.current) {
      sideFillRef.current.intensity = THREE.MathUtils.lerp(0.75, 0.52, tw);
    }

    if (hemiLightRef.current) {
      hemiLightRef.current.intensity = THREE.MathUtils.lerp(0.88, 0.6, tw);
    }

    if (candleBounceRef.current) {
      const candleFactor = candlesLitCount > 0 ? 0.38 + candlesLitCount * 0.09 : 0.16;
      candleBounceRef.current.intensity = candleFactor;
    }
  });

  return (
    <>
      {/* Balanced warm golden-hour & marble-bounce environment map */}
      <Environment resolution={256} frames={1} environmentIntensity={0.95}>
        <Lightformer
          form="circle"
          intensity={3.2}
          color="#ffd79a"
          scale={8}
          position={[-6, 5.5, -6]}
        />
        <Lightformer
          form="ring"
          intensity={1.7}
          color="#fff4e2"
          scale={14}
          position={[0, 8, 3]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.35}
          color="#fff0da"
          scale={[16, 8, 1]}
          position={[4, 3, 7]}
          rotation={[0, Math.PI, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.2}
          color="#f0e4d2"
          scale={[12, 12, 1]}
          position={[0, -4, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </Environment>

      {/* Main golden-hour sun from upper-left matching garden-bg.png (casts soft table shadow) */}
      <directionalLight
        ref={sunLightRef}
        position={[-3.2, 4.2, -1.2]}
        intensity={1.85}
        color="#ffd8a4"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={0.5}
        shadow-camera-far={14}
        shadow-camera-left={-1.1}
        shadow-camera-right={1.1}
        shadow-camera-top={1.1}
        shadow-camera-bottom={-1.1}
        shadow-bias={-0.0005}
        shadow-normalBias={0.025}
        shadow-radius={4}
      />

      {/* Soft front-right warm key light revealing ivory frosting, MAHIMA lettering & roses */}
      <directionalLight
        ref={keyFillRef}
        position={[2.0, 2.8, 3.8]}
        intensity={1.45}
        color="#fff2df"
      />

      {/* Gentle front-left wrap fill so sides of tiers stay soft & creamy without harsh darkness */}
      <directionalLight
        ref={sideFillRef}
        position={[-2.4, 1.9, 2.8]}
        intensity={0.75}
        color="#ffe8cb"
      />

      {/* Warm cream sky-to-marble hemisphere bounce (eliminates muddy grey-green underside shading) */}
      <hemisphereLight
        ref={hemiLightRef}
        args={['#fff5e6', '#d8c5a9', 0.88]}
      />

      {/* Warm tabletop & candle glow */}
      <pointLight
        ref={candleBounceRef}
        position={[0.12, 0.88, 0.42]}
        intensity={0.82}
        distance={3.2}
        decay={2}
        color="#ffd194"
      />
    </>
  );
}
