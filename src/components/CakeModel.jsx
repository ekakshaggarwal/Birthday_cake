import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import {
  SLICE_ANGLE_END,
  SLICE_ANGLE_START,
  buildCakeCutMeshes,
  buildUpperTierTrimmedMesh,
  createCakeInteriorTextures,
  isPointInSliceSector,
} from './cakeSliceGeometry.js';

export const CAKE_MODEL_URL = '/models/Mahima_Cake_Optimized.glb';

export const CANDLE_SPECS = [
  { id: 'candle_01', wickName: 'Cylinder.009', fallbackTip: [-0.1271, 4.1791, 0.8084] },
  { id: 'candle_02', wickName: 'Cylinder.001', fallbackTip: [-0.8153, 4.1208, 0.1638] },
  { id: 'candle_03', wickName: 'candle_wick_02', fallbackTip: [0.6184, 4.1899, 0.2446] },
  { id: 'candle_04', wickName: 'Cylinder.005', fallbackTip: [0.5679, 4.1402, -0.6900] },
  { id: 'candle_05', wickName: 'Cylinder.003', fallbackTip: [-0.2943, 4.1208, -0.1760] },
];

const LOWER_TIER_MESH_NAMES = ['cake_lower', 'Lower_tier_bottom.001', 'Lower_tier_top'];
const UPPER_TIER_MESH_NAMES = ['cake_upper'];

// Accidental offset duplicates exported in the GLB (+0.0096, +0.0126, +0.0088)
// that cause shadow-acne bands, double surfaces, and dark seam artifacts.
const OFFSET_DUPLICATE_NODES = [
  'Collection',
  'cake_lower.001',
  'cake_upper.001',
  'Lower_tier_bottom.002',
  'Lower_tier_top.001',
  'upper_tier_bottom.002',
  'upper_tier_top.002',
  'Sketchfab_model.004',
  'Sketchfab_model.005',
  'Sketchfab_model.006',
  'Sketchfab_model.007',
  'Object_4',
  'Object_4.001',
];

const SHADOW_CASTER_NAMES = new Set([
  'cake_lower',
  'cake_upper',
  'Cylinder.010',
  'Cylinder.011',
  'Cylinder.012',
]);

export default function CakeModel({
  scale = 0.118,
  position = [0, 0, 0],
  isCakeSplit = false,
  onReady,
  children,
}) {
  const gltf = useGLTF(CAKE_MODEL_URL);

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
        roughness: 0.8,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    [interiorMap, interiorBump]
  );

  const upperBottomCapMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#f5e4c8',
        roughness: 0.6,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    []
  );

  const {
    cleanedScene,
    candleTips,
    standBottomY,
    lowerTierMeshes,
    upperTierMeshes,
    wedgePearls,
    wedgeRoseMeshes,
    sliceRosesData,
    cutResult,
    trimmedUpper,
  } = useMemo(() => {
    const root = gltf.scene.clone(true);

    // 1. Remove duplicate "Collection" branch and accidental offset twin nodes
    OFFSET_DUPLICATE_NODES.forEach((name) => {
      const node = root.getObjectByName(name);
      if (node && node.parent) {
        node.parent.remove(node);
      }
    });

    // 2. Deduplicate offset twin pearl spheres (within 0.025 units of an existing pearl)
    const keptPearlPositions = [];
    const spheresToRemove = [];
    root.traverse((obj) => {
      if (obj.isMesh && obj.name?.startsWith('Sphere')) {
        const isDup = keptPearlPositions.some((p) => p.distanceTo(obj.position) < 0.025);
        if (isDup) {
          spheresToRemove.push(obj);
        } else {
          keptPearlPositions.push(obj.position.clone());
        }
      }
    });
    spheresToRemove.forEach((obj) => obj.parent?.remove(obj));

    // 3. Configure clean shadows & soft golden-hour material response without dark AO/shadow acne
    root.traverse((obj) => {
      if (obj.isMesh) {
        // Only primary cake tiers and stand cast shadows onto the marble tabletop;
        // prevent cake surfaces, piping, and double-sided petals from receiving harsh shadow-map acne.
        obj.castShadow = SHADOW_CASTER_NAMES.has(obj.name);
        obj.receiveShadow = false;

        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat) => {
          if (!mat) return;
          if (typeof mat.metalness === 'number' && mat.metalness > 1) {
            mat.metalness = 1;
          }

          // Reduce baked ambient occlusion on flowers/stems so edges stay luminous & clean
          if (mat.aoMap) {
            mat.aoMapIntensity = 0.25;
          }

          if (
            mat.name?.startsWith('Material.015') ||
            mat.name?.startsWith('Material.016') ||
            mat.name?.startsWith('Material.017') ||
            mat.name === 'Material.014'
          ) {
            // Antique gold stand & MAHIMA lettering
            mat.envMapIntensity = 1.45;
          } else if (
            mat.name === 'Ivory_buttercream' ||
            mat.name === 'Material.001' ||
            mat.name === 'Material.004' ||
            mat.name === 'Material.005' ||
            mat.name === 'Material.006' ||
            mat.name === 'Material.007'
          ) {
            // Preserve warm ivory buttercream color & velvety highlights
            mat.roughness = 0.36;
            mat.envMapIntensity = 0.85;
          } else {
            mat.envMapIntensity = 0.85;
          }
          mat.needsUpdate = true;
        });
      }
    });

    root.updateMatrixWorld(true);

    const baseObj = root.getObjectByName('Cylinder.012');
    let minY = -1.366;
    if (baseObj) {
      const box = new THREE.Box3().setFromObject(baseObj);
      minY = box.min.y;
    }

    const tips = CANDLE_SPECS.map((spec) => {
      const wickObj = root.getObjectByName(spec.wickName);
      if (wickObj) {
        const box = new THREE.Box3().setFromObject(wickObj);
        const center = new THREE.Vector3();
        box.getCenter(center);
        return {
          id: spec.id,
          position: [center.x, box.max.y, center.z],
        };
      }
      return { id: spec.id, position: spec.fallbackTip };
    });

    const lowerSources = LOWER_TIER_MESH_NAMES.map((n) => root.getObjectByName(n)).filter(Boolean);
    const upperSources = UPPER_TIER_MESH_NAMES.map((n) => root.getObjectByName(n)).filter(Boolean);

    const sectorPearls = [];
    root.traverse((obj) => {
      if (obj.isMesh && obj.name?.startsWith('Sphere')) {
        const p = obj.position;
        if (isPointInSliceSector(p.x, p.y, p.z)) {
          sectorPearls.push(obj);
        }
      }
    });

    const sectorRoses = [];
    const sectorRosesData = [];
    const roseBox = new THREE.Box3();
    const roseCenter = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();

    root.traverse((obj) => {
      if (obj.isMesh && obj.name?.includes('petal_')) {
        roseBox.setFromObject(obj);
        roseBox.getCenter(roseCenter);
        let ang = Math.atan2(roseCenter.x, roseCenter.z);
        if (ang < 0) ang += Math.PI * 2;
        if (ang >= SLICE_ANGLE_START && ang <= SLICE_ANGLE_END && roseCenter.y < 2.2) {
          sectorRoses.push(obj);
          obj.matrixWorld.decompose(pos, quat, scl);
          sectorRosesData.push({
            geometry: obj.geometry,
            material: obj.material,
            position: [pos.x, pos.y, pos.z],
            quaternion: [quat.x, quat.y, quat.z, quat.w],
            scale: [scl.x, scl.y, scl.z],
          });
        }
      }
    });

    const split = buildCakeCutMeshes(lowerSources, {
      radius: 2.00055,
      yMin: -0.2,
      yMax: 1.4,
    });

    const trimmed = buildUpperTierTrimmedMesh(root.getObjectByName('cake_upper'), 1.4);

    return {
      cleanedScene: root,
      candleTips: tips,
      standBottomY: minY,
      lowerTierMeshes: lowerSources,
      upperTierMeshes: upperSources,
      wedgePearls: sectorPearls,
      wedgeRoseMeshes: sectorRoses,
      sliceRosesData: sectorRosesData,
      cutResult: split,
      trimmedUpper: trimmed,
    };
  }, [gltf]);

  useEffect(() => {
    lowerTierMeshes.forEach((m) => {
      m.visible = !isCakeSplit;
    });
    upperTierMeshes.forEach((m) => {
      m.visible = !isCakeSplit;
    });
    wedgePearls.forEach((p) => {
      p.visible = !isCakeSplit;
    });
    wedgeRoseMeshes.forEach((r) => {
      r.visible = !isCakeSplit;
    });
  }, [isCakeSplit, lowerTierMeshes, upperTierMeshes, wedgePearls, wedgeRoseMeshes]);

  useEffect(() => {
    if (onReady) {
      onReady({
        candleTips,
        standBottomY,
        cakeGroupOffsetY: -standBottomY * scale,
        scale,
        sliceData: {
          sliceParts: cutResult.sliceParts,
          sliceCapGeos: cutResult.sliceCapGeos,
          slicePearls: wedgePearls.map((p) => ({
            geometry: p.geometry,
            material: p.material,
            position: [p.position.x, p.position.y, p.position.z],
            rotation: [p.rotation.x, p.rotation.y, p.rotation.z],
            scale: [p.scale.x, p.scale.y, p.scale.z],
          })),
          sliceRoses: sliceRosesData,
        },
      });
    }
  }, [candleTips, standBottomY, scale, cutResult, wedgePearls, sliceRosesData, onReady]);

  const groundedY = position[1] - standBottomY * scale;

  return (
    <group position={[position[0], groundedY, position[2]]} scale={scale} name="MahimaCakeRoot">
      <primitive object={cleanedScene} />

      {isCakeSplit && (
        <group name="CakeCutState">
          {cutResult.remainderParts.map((part, idx) => (
            <mesh
              key={`rem-${idx}`}
              geometry={part.geometry}
              material={part.material}
              castShadow
            />
          ))}
          {cutResult.cakeCapGeos.map((geo, idx) => (
            <mesh
              key={`cap-${idx}`}
              geometry={geo}
              material={interiorMaterial}
              castShadow
            />
          ))}

          {trimmedUpper && (
            <>
              <mesh
                geometry={trimmedUpper.trimmedGeo}
                material={trimmedUpper.trimmedMat}
                castShadow
              />
              <mesh
                geometry={trimmedUpper.bottomCapGeo}
                material={upperBottomCapMaterial}
              />
            </>
          )}
        </group>
      )}

      {children}
    </group>
  );
}

useGLTF.preload(CAKE_MODEL_URL);
