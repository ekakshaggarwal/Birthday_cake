import { Suspense, useCallback, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import CakeModel from '../components/CakeModel.jsx';
import CandleFlames from '../components/CandleFlames.jsx';
import CakeCuttingCeremony from '../components/CakeCuttingCeremony.jsx';
import CameraChoreographer from '../animations/CameraChoreographer.jsx';
import GardenLighting from './GardenLighting.jsx';

export default function ExperienceCanvas({
  stage = 'intro',
  onCakeLoaded,
  twilightTarget = 0.1,
  litStates = [true, true, true, true, true],
  windStrength = 0,
  ceremonyState = 'intact',
  activeCutIndex = 1,
  cutProgress = 0,
  isCakeSplit = false,
  onKnifePickup,
  onPickupReady,
  onServeComplete,
}) {
  const [cakeInfo, setCakeInfo] = useState(null);
  const controlsRef = useRef();
  const candlesLitCount = litStates.filter(Boolean).length;

  const handleReady = useCallback(
    (info) => {
      setCakeInfo(info);
      onCakeLoaded?.(info);
    },
    [onCakeLoaded]
  );

  const cuttingVisible = stage === 'cutting' || stage === 'celebration';
  const orbitLocked = stage === 'cutting' && (ceremonyState === 'pickup' || ceremonyState === 'cutting' || ceremonyState === 'separating');

  const isCoarsePointer =
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

  return (
    <Canvas
      shadows="soft"
      dpr={isCoarsePointer ? [1, 1.5] : [1, 2]}
      camera={{ position: [-0.041, 0.768, 3.126], fov: 36, near: 0.05, far: 40 }}
      gl={{
        alpha: true,
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.06,
        powerPreference: 'high-performance',
      }}
      style={{ background: 'transparent' }}
    >
      <GardenLighting twilightTarget={twilightTarget} candlesLitCount={candlesLitCount} />

      <Suspense fallback={null}>
        {/* Transparent shadow-catcher covering the marble tabletop & outward dessert plate */}
        <mesh position={[0, 0.0005, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[0.48, 64]} />
          <shadowMaterial transparent opacity={0.26} color="#2c2317" />
        </mesh>

        <ContactShadows
          position={[0, 0.001, 0]}
          opacity={0.46}
          scale={0.98}
          blur={1.7}
          far={0.55}
          color="#241c11"
        />

        {/* Scale 0.118 keeps cake centered while leaving ample clearance for the outward plate */}
        <CakeModel
          scale={0.118}
          position={[0, 0, 0]}
          isCakeSplit={isCakeSplit}
          onReady={handleReady}
        >
          {cakeInfo && (
            <CandleFlames
              candleTips={cakeInfo.candleTips}
              litStates={litStates}
              windStrength={windStrength}
            />
          )}
        </CakeModel>

        {cakeInfo && (
          <CakeCuttingCeremony
            active={cuttingVisible}
            ceremonyState={ceremonyState}
            activeCutIndex={activeCutIndex}
            cutProgress={cutProgress}
            isCakeSplit={isCakeSplit}
            cakeScale={cakeInfo.scale}
            cakeGroupOffsetY={cakeInfo.cakeGroupOffsetY}
            sliceData={cakeInfo.sliceData}
            onKnifePickup={onKnifePickup}
            onPickupReady={onPickupReady}
            onServeComplete={onServeComplete}
          />
        )}
      </Suspense>

      <OrbitControls
        ref={controlsRef}
        enabled={!orbitLocked}
        target={[-0.041, 0.381, 0]}
        enablePan={false}
        enableZoom={false}
        minAzimuthAngle={-0.14}
        maxAzimuthAngle={0.14}
        minPolarAngle={1.36}
        maxPolarAngle={1.52}
        enableDamping
        dampingFactor={0.07}
      />

      <CameraChoreographer stage={stage} controlsRef={controlsRef} />
    </Canvas>
  );
}
