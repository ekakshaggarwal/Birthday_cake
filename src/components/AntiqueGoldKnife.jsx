import { useMemo } from 'react';
import * as THREE from 'three';

/**
 * Generates brushed champagne-gold & chased antique filigree bump/roughness textures
 * for the blade and handle.
 */
function createKnifeEngravingTextures() {
  const w = 512;
  const h = 256;
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  bumpCanvas.width = roughCanvas.width = w;
  bumpCanvas.height = roughCanvas.height = h;

  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  // Neutral mid-height metal base
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#383838'; // ~0.22 roughness
  rCtx.fillRect(0, 0, w, h);

  // Fine longitudinal brushed metal grain
  for (let i = 0; i < 900; i++) {
    const y = Math.random() * h;
    const alpha = 0.04 + Math.random() * 0.06;
    bCtx.strokeStyle = Math.random() > 0.5 ? `rgba(210,210,210,${alpha})` : `rgba(60,60,60,${alpha})`;
    bCtx.lineWidth = 0.8;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(w, y);
    bCtx.stroke();
  }

  // Engraved botanical scroll border along the handle/heel band
  bCtx.strokeStyle = 'rgba(35, 35, 35, 0.72)';
  bCtx.lineWidth = 2.2;
  rCtx.strokeStyle = 'rgba(130, 130, 130, 0.7)';
  rCtx.lineWidth = 2.2;

  for (let x = 24; x < w - 24; x += 36) {
    [bCtx, rCtx].forEach((ctx) => {
      ctx.beginPath();
      ctx.arc(x, h * 0.5, 11, 0.2, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 18, h * 0.5, 8, Math.PI * 1.15, Math.PI * 2.4);
      ctx.stroke();
    });
  }

  // Twin engraved border fillets
  [26, h - 26].forEach((yLine) => {
    bCtx.strokeStyle = 'rgba(42, 42, 42, 0.65)';
    bCtx.lineWidth = 2;
    bCtx.beginPath();
    bCtx.moveTo(0, yLine);
    bCtx.lineTo(w, yLine);
    bCtx.stroke();
  });

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  return { bumpMap, roughnessMap };
}

/**
 * Builds a refined sculpted 3D cake-knife blade along +Z (heel at z=0, tip at z=0.25)
 * with an arched spine, beveled cutting edge along -Y, and subtle central ridge.
 * When rotated Z=0, the blade is vertical (cutting edge down along -Y, spine up along +Y).
 */
function createSculptedBladeGeometry() {
  const segments = 24;
  const length = 0.245;

  const positions = [];
  const uvs = [];
  const indices = [];

  // Cross-section at each Z station:
  // 0: spineTop (0, +hTop, z)
  // 1: ridgeRight (+halfThick, +hMid, z)
  // 2: edgeBottom (0, -hBot, z)
  // 3: ridgeLeft (-halfThick, +hMid, z)
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const z = t * length;

    // Graceful sabre taper: full height at heel, curving smoothly to pointed tip
    const taper = Math.pow(1 - t, 0.62);
    const spineArch = Math.sin(t * Math.PI) * 0.0035;
    const hTop = 0.0155 * taper + spineArch * (1 - t * 0.4);
    const hMid = 0.0035 * taper;
    const hBot = -0.0145 * taper + (t > 0.72 ? (t - 0.72) * 0.032 : 0);
    const halfThick = 0.0024 * Math.pow(1 - t, 0.45);

    positions.push(
      0, hTop, z,
      halfThick, hMid, z,
      0, hBot, z,
      -halfThick, hMid, z
    );

    uvs.push(
      t, 1.0,
      t, 0.5,
      t, 0.0,
      t, 0.5
    );
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;

    // 4 faceted bevel strips around the blade
    for (let k = 0; k < 4; k++) {
      const kNext = (k + 1) % 4;
      indices.push(a + k, b + k, b + kNext);
      indices.push(a + k, b + kNext, a + kNext);
    }
  }

  // Heel cap at i = 0
  indices.push(0, 3, 2, 0, 2, 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Refined antique champagne-gold 3D cake knife.
 * - Blade extends along +Z (cutting edge down along -Y when resting roll = 0, or laid flat when roll = Math.PI/2).
 * - Turned bolster, collar, and fluted engraved handle extend along -Z.
 */
export function AntiqueGoldKnife({
  knifeRef,
  position = [0.275, 0.009, 0.175],
  rotation = [0, 3.8, Math.PI / 2],
  scale = 0.56,
  onClick,
  onPointerDown,
  visible = true,
}) {
  const { bladeGeo, bolsterGeo, handleGeo, bumpMap, roughnessMap } = useMemo(() => {
    const { bumpMap: bMap, roughnessMap: rMap } = createKnifeEngravingTextures();
    const bGeo = createSculptedBladeGeometry();

    // Ornate stepped ferrule/bolster bridging blade heel (z=0) to handle (z=-0.032)
    const bolsterPts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.0085, 0.003),
      new THREE.Vector2(0.0125, 0.008),
      new THREE.Vector2(0.0105, 0.014),
      new THREE.Vector2(0.0135, 0.019),
      new THREE.Vector2(0.0095, 0.025),
      new THREE.Vector2(0.0108, 0.032),
    ];
    const bolGeo = new THREE.LatheGeometry(bolsterPts, 28);
    bolGeo.rotateX(-Math.PI / 2);

    // Contoured antique handle with subtle grip swell and rounded teardrop pommel
    const handlePts = [
      new THREE.Vector2(0.0108, 0.032),
      new THREE.Vector2(0.0115, 0.048),
      new THREE.Vector2(0.0138, 0.088),
      new THREE.Vector2(0.0146, 0.118),
      new THREE.Vector2(0.0125, 0.145),
      new THREE.Vector2(0.0092, 0.162),
      new THREE.Vector2(0.0112, 0.172),
      new THREE.Vector2(0.0075, 0.181),
      new THREE.Vector2(0.0, 0.185),
    ];
    const hGeo = new THREE.LatheGeometry(handlePts, 32);
    hGeo.rotateX(-Math.PI / 2);

    return {
      bladeGeo: bGeo,
      bolsterGeo: bolGeo,
      handleGeo: hGeo,
      bumpMap: bMap,
      roughnessMap: rMap,
    };
  }, []);

  if (!visible) return null;

  return (
    <group
      ref={knifeRef}
      position={position}
      rotation={rotation}
      scale={scale}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      onPointerDown={(e) => {
        if (onPointerDown) {
          e.stopPropagation();
          onPointerDown(e);
        }
      }}
      onPointerOver={() => {
        if (onClick || onPointerDown) {
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
      name="AntiqueGoldKnife"
    >
      {/* Sculpted champagne-gold blade */}
      <mesh geometry={bladeGeo} castShadow>
        <meshStandardMaterial
          color="#f0ddb2"
          metalness={0.94}
          roughness={0.18}
          roughnessMap={roughnessMap}
          bumpMap={bumpMap}
          bumpScale={0.0005}
          envMapIntensity={1.5}
        />
      </mesh>

      {/* Stepped antique-gold bolster collar */}
      <mesh geometry={bolsterGeo} castShadow>
        <meshStandardMaterial
          color="#b88635"
          metalness={0.92}
          roughness={0.22}
          envMapIntensity={1.4}
        />
      </mesh>

      {/* Contoured engraved antique-gold handle */}
      <mesh geometry={handleGeo} castShadow>
        <meshStandardMaterial
          color="#c49442"
          metalness={0.9}
          roughness={0.25}
          roughnessMap={roughnessMap}
          bumpMap={bumpMap}
          bumpScale={0.0012}
          envMapIntensity={1.35}
        />
      </mesh>
    </group>
  );
}

/**
 * Matching porcelain & antique-gold dessert plate resting on the marble tabletop.
 */
export function DessertPlate({ position = [-0.34, 0.002, 0.255], scale = 0.72, visible = true }) {
  const plateGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.072, 0.0),
      new THREE.Vector2(0.088, 0.003),
      new THREE.Vector2(0.128, 0.013),
      new THREE.Vector2(0.135, 0.016),
      new THREE.Vector2(0.133, 0.019),
      new THREE.Vector2(0.084, 0.007),
      new THREE.Vector2(0.0, 0.006),
    ];
    return new THREE.LatheGeometry(pts, 48);
  }, []);

  if (!visible) return null;

  return (
    <group position={position} scale={scale} name="DessertPlateGroup">
      <mesh geometry={plateGeo} castShadow>
        <meshPhysicalMaterial
          color="#fcf8f1"
          roughness={0.14}
          metalness={0.04}
          clearcoat={0.6}
          clearcoatRoughness={0.12}
        />
      </mesh>
      <mesh position={[0, 0.017, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.133, 0.0022, 10, 48]} />
        <meshStandardMaterial color="#bd8c38" metalness={0.92} roughness={0.22} envMapIntensity={1.4} />
      </mesh>
      <mesh position={[0, 0.007, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.082, 0.0014, 8, 48]} />
        <meshStandardMaterial color="#bd8c38" metalness={0.92} roughness={0.24} envMapIntensity={1.3} />
      </mesh>
    </group>
  );
}
