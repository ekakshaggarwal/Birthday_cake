import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';
import { AntiqueGoldKnife, DessertPlate } from './AntiqueGoldKnife.jsx';
import {
  SLICE_ANGLE_END,
  SLICE_ANGLE_START,
  createCakeInteriorTextures,
} from './cakeSliceGeometry.js';

/**
 * 5-State Cake Cutting & Serving Ceremony:
 * - 'intact':     STATE 1 — Cake intact, knife rests stationary on table beside cake.
 * - 'pickup':     STATE 2 — Visitor clicked/tapped knife; birthday song starts immediately;
 *                           knife moves smoothly to poised cut position; cake stays intact.
 * - 'cutting':    STATE 3 — Visitor performs 2 deliberate downward drag/swipe cuts;
 *                           knife tracks drag progress directly without auto-cutting.
 * - 'separating': STATE 4 — Cut complete; matching cut cake + separate wedge revealed;
 *                           knife slides under wedge and pulls slice radially outward.
 * - 'serving':    STATE 5 — Separate slice arcs smoothly onto dessert plate.
 * - 'served':     STATE 5 complete — Slice rests on plate, remaining cake stays incomplete.
 */
export default function CakeCuttingCeremony({
  active,
  ceremonyState, // 'intact' | 'pickup' | 'cutting' | 'separating' | 'serving' | 'served'
  activeCutIndex = 1, // 1 or 2
  cutProgress = 0, // 0..1 driven by visitor drag/swipe
  isCakeSplit = false,
  cakeScale = 0.175,
  cakeGroupOffsetY = 0.239,
  sliceData,
  onKnifePickup,
  onPickupReady,
  onServeComplete,
}) {
  const knifeRef = useRef();
  const sliceGroupRef = useRef();
  const tlRef = useRef(null);
  const onPickupReadyRef = useRef(onPickupReady);
  const onServeCompleteRef = useRef(onServeComplete);
  onPickupReadyRef.current = onPickupReady;
  onServeCompleteRef.current = onServeComplete;

  const { map: interiorMap, bumpMap: interiorBump } = useMemo(
    () => createCakeInteriorTextures(),
    []
  );
  const interiorMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: interiorMap,
        bumpMap: interiorBump,
        bumpScale: 0.018,
        roughness: 0.82,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    [interiorMap, interiorBump]
  );

  // Tabletop positions calibrated so the served slice & plate clear the whole cake completely:
  // - Cake centered at [0, 0, 0] (cake_lower r=0.236, stand plate r=0.307, base r=0.150)
  // - Dessert plate moved outward on front-left [-0.34, 0.002, 0.255] (dist=0.425, r=0.097)
  // - Knife angled diagonally on front-right [0.275, 0.009, 0.175] (clear of base & plate)
  const restingKnifePos = useMemo(() => [0.275, 0.009, 0.175], []);
  const restingKnifeRot = useMemo(() => [0, 3.8, Math.PI / 2], []);
  const knifeScale = 0.56;
  const platePos = useMemo(() => [-0.34, 0.002, 0.255], []);
  const plateScale = 0.72;

  // World-space cut vertical bounds of cake_lower (y_local: -0.20 .. 1.40)
  const cutTopY = cakeGroupOffsetY + 1.52 * cakeScale;
  const cutBottomY = cakeGroupOffsetY - 0.14 * cakeScale;
  const heelRadius = cakeScale * 2.15; // keeps handle outside 2.00-radius cake while blade reaches inward

  // STATE 2: Knife pickup animation (smooth ease, zero cutting)
  useEffect(() => {
    if (!active || !knifeRef.current) return;

    if (ceremonyState === 'intact') {
      knifeRef.current.position.set(...restingKnifePos);
      knifeRef.current.rotation.set(...restingKnifeRot);
      return;
    }

    if (ceremonyState === 'pickup') {
      const p1X = Math.sin(SLICE_ANGLE_START) * heelRadius;
      const p1Z = Math.cos(SLICE_ANGLE_START) * heelRadius;

      if (tlRef.current) tlRef.current.kill();
      const tl = gsap.timeline({
        onComplete: () => {
          onPickupReadyRef.current?.();
        },
      });
      tl.to(knifeRef.current.position, {
        x: p1X,
        y: cutTopY + 0.09,
        z: p1Z,
        duration: 1.05,
        ease: 'power2.inOut',
      }).to(
        knifeRef.current.rotation,
        {
          x: 0.08,
          y: Math.PI + SLICE_ANGLE_START,
          z: 0, // Edge-down for cutting
          duration: 1.05,
          ease: 'power2.inOut',
        },
        '<'
      );
      tlRef.current = tl;
      return () => tl.kill();
    }
  }, [
    active,
    ceremonyState,
    restingKnifePos,
    restingKnifeRot,
    heelRadius,
    cutTopY,
  ]);

  // Smoothly transition knife from Cut 1 position to Cut 2 position when activeCutIndex changes to 2
  const cut2TransitionRef = useRef(false);
  useEffect(() => {
    if (ceremonyState === 'cutting' && activeCutIndex === 2 && knifeRef.current) {
      cut2TransitionRef.current = true;
      const p2X = Math.sin(SLICE_ANGLE_END) * heelRadius;
      const p2Z = Math.cos(SLICE_ANGLE_END) * heelRadius;

      const tl = gsap.timeline({
        onComplete: () => {
          cut2TransitionRef.current = false;
        },
      });
      tl.to(knifeRef.current.position, {
        y: cutTopY + 0.11,
        duration: 0.42,
        ease: 'power2.out',
      })
        .to(knifeRef.current.position, {
          x: p2X,
          y: cutTopY + 0.09,
          z: p2Z,
          duration: 0.55,
          ease: 'power2.inOut',
        })
        .to(
          knifeRef.current.rotation,
          {
            y: Math.PI + SLICE_ANGLE_END,
            duration: 0.55,
            ease: 'power2.inOut',
          },
          '<'
        );
      return () => {
        cut2TransitionRef.current = false;
        tl.kill();
      };
    }
  }, [ceremonyState, activeCutIndex, heelRadius, cutTopY]);

  // STATE 3: Live knife tracking during visitor's deliberate drag/swipe
  useFrame((_, delta) => {
    if (!active || ceremonyState !== 'cutting' || !knifeRef.current || cut2TransitionRef.current) {
      return;
    }
    const targetY = THREE.MathUtils.lerp(cutTopY + 0.09, cutBottomY, cutProgress);
    knifeRef.current.position.y = THREE.MathUtils.lerp(
      knifeRef.current.position.y,
      targetY,
      Math.min(1, delta * 18)
    );
  });

  // STATE 4 & STATE 5: Slice Separation -> Smooth Serving onto Dessert Plate
  useEffect(() => {
    if (!active || ceremonyState !== 'separating' || !knifeRef.current || !sliceGroupRef.current) {
      return;
    }

    if (tlRef.current) tlRef.current.kill();
    const knife = knifeRef.current;
    const slice = sliceGroupRef.current;
    const midAngle = (SLICE_ANGLE_START + SLICE_ANGLE_END) * 0.5;

    const midHeelX = Math.sin(midAngle) * (heelRadius * 0.96);
    const midHeelZ = Math.cos(midAngle) * (heelRadius * 0.96);

    const pullOutDist = 0.11;
    const pullX = Math.sin(midAngle) * pullOutDist;
    const pullZ = Math.cos(midAngle) * pullOutDist;

    // Rotate slice +1.05 rad (+60 deg) on arrival so its outer rim clears the whole cake
    // (closest vertex dist = 0.342 > stand r=0.307 & cake r=0.236) and exposed sponge faces forward
    const servedRotY = 1.05;
    const servedMidAngle = midAngle + servedRotY;
    const wedgeCentroidOffset = 1.25 * cakeScale;
    const targetSliceX = platePos[0] - Math.sin(servedMidAngle) * wedgeCentroidOffset;
    const targetSliceZ = platePos[2] - Math.cos(servedMidAngle) * wedgeCentroidOffset;
    const targetSliceY = platePos[1] + 0.21 * cakeScale + 0.007;

    const tl = gsap.timeline();

    // Lift knife slightly, turn flat as a server, and slide beneath the detached slice
    tl.set(slice.position, { x: 0, y: cakeGroupOffsetY, z: 0 })
      .set(slice.rotation, { x: 0, y: 0, z: 0 })
      .to(knife.position, { y: cutTopY + 0.07, duration: 0.35, ease: 'power2.out' })
      .to(knife.position, {
        x: midHeelX,
        y: cutBottomY + 0.004,
        z: midHeelZ,
        duration: 0.55,
        ease: 'power2.inOut',
      })
      .to(
        knife.rotation,
        {
          x: 0.03,
          y: Math.PI + midAngle,
          z: Math.PI / 2, // Flat server orientation
          duration: 0.55,
          ease: 'power2.inOut',
        },
        '<'
      )

      // STATE 4: Visibly pull detached slice radially outward from the cake
      .addLabel('separate')
      .to(
        slice.position,
        {
          x: pullX,
          y: cakeGroupOffsetY + 0.035,
          z: pullZ,
          duration: 0.9,
          ease: 'power2.out',
        },
        'separate'
      )
      .to(
        knife.position,
        {
          x: midHeelX + pullX,
          y: cutBottomY + 0.039,
          z: midHeelZ + pullZ,
          duration: 0.9,
          ease: 'power2.out',
        },
        'separate'
      )

      // STATE 5: Lift and carry slice gracefully in an arc onto the dessert plate
      .addLabel('serve')
      .to(
        slice.position,
        {
          x: targetSliceX,
          y: targetSliceY + 0.16,
          z: targetSliceZ,
          duration: 1.15,
          ease: 'power2.inOut',
        },
        'serve'
      )
      .to(
        slice.rotation,
        {
          y: servedRotY,
          duration: 1.15,
          ease: 'power2.inOut',
        },
        'serve'
      )
      .to(
        knife.position,
        {
          x: platePos[0] + Math.sin(servedMidAngle) * 0.11,
          y: targetSliceY + 0.135,
          z: platePos[2] + Math.cos(servedMidAngle) * 0.11,
          duration: 1.15,
          ease: 'power2.inOut',
        },
        'serve'
      )
      .to(
        knife.rotation,
        {
          y: Math.PI + servedMidAngle,
          duration: 1.15,
          ease: 'power2.inOut',
        },
        'serve'
      )
      // Lower slice cleanly onto the porcelain plate
      .to(slice.position, {
        y: targetSliceY,
        duration: 0.55,
        ease: 'power2.out',
      })
      .to(
        knife.position,
        {
          y: targetSliceY - 0.004,
          duration: 0.55,
          ease: 'power2.out',
        },
        '<'
      )
      // Slide knife out and return smoothly to its diagonal resting spot beside the cake
      .to(knife.position, {
        x: restingKnifePos[0],
        y: restingKnifePos[1],
        z: restingKnifePos[2],
        duration: 0.9,
        ease: 'power2.inOut',
      })
      .to(
        knife.rotation,
        {
          x: restingKnifeRot[0],
          y: restingKnifeRot[1],
          z: restingKnifeRot[2],
          duration: 0.85,
          ease: 'power2.inOut',
        },
        '<'
      )
      .call(() => {
        onServeCompleteRef.current?.();
      });

    tlRef.current = tl;
    return () => {
      tl.kill();
    };
  }, [
    active,
    ceremonyState,
    cakeScale,
    cakeGroupOffsetY,
    heelRadius,
    cutTopY,
    cutBottomY,
    platePos,
    restingKnifePos,
    restingKnifeRot,
  ]);

  if (!active) return null;

  return (
    <group name="CakeCuttingCeremonyGroup">
      <DessertPlate position={platePos} scale={plateScale} visible={active} />

      <AntiqueGoldKnife
        knifeRef={knifeRef}
        position={restingKnifePos}
        rotation={restingKnifeRot}
        scale={knifeScale}
        onClick={ceremonyState === 'intact' ? onKnifePickup : undefined}
        visible={active}
      />

      {/* Separate 3D cake wedge (revealed ONLY after Cut 2 completes) */}
      <group
        ref={sliceGroupRef}
        position={[0, cakeGroupOffsetY, 0]}
        scale={cakeScale}
        visible={isCakeSplit}
        name="ServedCakeSlice"
      >
        {sliceData && (
          <>
            {sliceData.sliceParts.map((part, idx) => (
              <mesh
                key={`sp-${idx}`}
                geometry={part.geometry}
                material={part.material}
                castShadow
              />
            ))}
            {sliceData.sliceCapGeos.map((geo, idx) => (
              <mesh
                key={`sc-${idx}`}
                geometry={geo}
                material={interiorMaterial}
                castShadow
              />
            ))}
            {sliceData.slicePearls.map((pearl, idx) => (
              <mesh
                key={`spl-${idx}`}
                geometry={pearl.geometry}
                material={pearl.material}
                position={pearl.position}
                rotation={pearl.rotation}
                scale={pearl.scale}
              />
            ))}
            {sliceData.sliceRoses?.map((rose, idx) => (
              <mesh
                key={`sr-${idx}`}
                geometry={rose.geometry}
                material={rose.material}
                position={rose.position}
                quaternion={rose.quaternion}
                scale={rose.scale}
              />
            ))}
          </>
        )}
      </group>
    </group>
  );
}
