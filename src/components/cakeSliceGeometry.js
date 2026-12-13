import * as THREE from 'three';

/**
 * Exact radial wedge angles (0 = +Z, +PI/2 = +X).
 * Positioned at [38.9 deg, 60.2 deg] on the front-right of cake_lower:
 * - Clears rose petal_0.011 (12.8..38.4 deg) on the left and petal_0.013 (60.7..86.0 deg) on the right.
 * - Clears pearl Sphere.080 (38.3 deg) and Sphere.087 (60.7 deg).
 * - Carries rose petal_0.012 (centered ~51 deg) and pearls 0.081..0.086 cleanly on the removed slice.
 * - Leaves upper-tier MAHIMA lettering and all 5 candles 100% intact.
 */
export const SLICE_ANGLE_START = THREE.MathUtils.degToRad(38.9);
export const SLICE_ANGLE_END = THREE.MathUtils.degToRad(60.2);

/**
 * Generates realistic multi-layered vanilla sponge, buttercream filling,
 * and outer frosting crust textures (diffuse + tactile crumb bumpMap).
 */
export function createCakeInteriorTextures() {
  const w = 512;
  const h = 512;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = w;
  colorCanvas.height = bumpCanvas.height = h;

  const ctx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  // Warm golden-vanilla sponge base
  ctx.fillStyle = '#e5be82';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, w, h);

  // Subtle vertical bake tone variation
  const spongeGrad = ctx.createLinearGradient(0, 0, 0, h);
  spongeGrad.addColorStop(0, 'rgba(205, 155, 86, 0.14)');
  spongeGrad.addColorStop(0.5, 'rgba(250, 224, 178, 0.08)');
  spongeGrad.addColorStop(1, 'rgba(196, 145, 78, 0.16)');
  ctx.fillStyle = spongeGrad;
  ctx.fillRect(0, 0, w, h);

  // Fine porous sponge crumb pores
  let seed = 2412;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 9500; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 0.7 + rand() * 2.1;
    const dark = rand() > 0.42;
    ctx.fillStyle = dark ? 'rgba(168, 114, 54, 0.25)' : 'rgba(255, 240, 212, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = dark ? 'rgba(35, 35, 35, 0.35)' : 'rgba(215, 215, 215, 0.25)';
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Two smooth ivory whipped-buttercream filling bands separating 3 sponge tiers
  const drawCreamLayer = (yCenter, thickness) => {
    const grad = ctx.createLinearGradient(0, yCenter - thickness, 0, yCenter + thickness);
    grad.addColorStop(0, 'rgba(251, 242, 228, 0.12)');
    grad.addColorStop(0.22, '#fcf4e7');
    grad.addColorStop(0.5, '#fff9ef');
    grad.addColorStop(0.78, '#f6e7cf');
    grad.addColorStop(1, 'rgba(251, 242, 228, 0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, yCenter - thickness * 0.65, w, thickness * 1.3);

    // Smooth cream fill is flatter in bump map than porous sponge
    bCtx.fillStyle = '#c8c8c8';
    bCtx.fillRect(0, yCenter - thickness * 0.45, w, thickness * 0.9);
  };

  drawCreamLayer(h * 0.33, 30);
  drawCreamLayer(h * 0.67, 30);

  // Outer buttercream frosting coat along top, bottom, and outer arc edge (u = 1)
  ctx.fillStyle = '#f5e2c6';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillRect(0, h - 20, w, 20);
  ctx.fillRect(w - 26, 0, 26, h);

  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, w, 24);
  bCtx.fillRect(0, h - 20, w, 20);
  bCtx.fillRect(w - 26, 0, 26, h);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);

  return { map, bumpMap };
}

/**
 * Clips a triangle list against an arbitrary plane: (pos . normal - dPlane) * sign >= 0.
 */
function clipTriangleListAgainstPlane(triangles, planeNormal, planeConstant = 0, keepPositive = true) {
  const sign = keepPositive ? 1 : -1;
  const dist = (v) => (v.pos.dot(planeNormal) - planeConstant) * sign;
  const lerpVert = (a, b, t) => ({
    pos: new THREE.Vector3().lerpVectors(a.pos, b.pos, t),
    norm: new THREE.Vector3().lerpVectors(a.norm, b.norm, t).normalize(),
    uv: new THREE.Vector2().lerpVectors(a.uv, b.uv, t),
  });

  const out = [];
  for (let i = 0; i < triangles.length; i++) {
    const tri = triangles[i];
    const inside = [];
    const outside = [];

    for (let k = 0; k < 3; k++) {
      const d = dist(tri[k]);
      if (d >= -1e-5) inside.push({ v: tri[k], d });
      else outside.push({ v: tri[k], d });
    }

    if (inside.length === 3) {
      out.push(tri);
    } else if (inside.length === 1 && outside.length === 2) {
      const A = inside[0];
      const B = outside[0];
      const C = outside[1];
      const tAB = A.d / (A.d - B.d);
      const tAC = A.d / (A.d - C.d);
      const AB = lerpVert(A.v, B.v, tAB);
      const AC = lerpVert(A.v, C.v, tAC);
      const iA = tri.indexOf(A.v);
      const nextIsB = tri[(iA + 1) % 3] === B.v;
      out.push(nextIsB ? [A.v, AB, AC] : [A.v, AC, AB]);
    } else if (inside.length === 2 && outside.length === 1) {
      const A = inside[0];
      const B = inside[1];
      const C = outside[0];
      const tAC = A.d / (A.d - C.d);
      const tBC = B.d / (B.d - C.d);
      const AC = lerpVert(A.v, C.v, tAC);
      const BC = lerpVert(B.v, C.v, tBC);
      const iC = tri.indexOf(C.v);
      const afterCIsA = tri[(iC + 1) % 3] === A.v;
      if (afterCIsA) {
        out.push([A.v, B.v, BC]);
        out.push([A.v, BC, AC]);
      } else {
        out.push([B.v, A.v, AC]);
        out.push([B.v, AC, BC]);
      }
    }
  }
  return out;
}

function extractLocalTriangles(mesh) {
  const geo = mesh.geometry;
  const posAttr = geo.attributes.position;
  const normAttr = geo.attributes.normal;
  const uvAttr = geo.attributes.uv;
  const index = geo.index;

  mesh.updateMatrix();
  const mat = mesh.matrix;
  const normMat = new THREE.Matrix3().getNormalMatrix(mat);

  const readVert = (idx) => {
    const pos = new THREE.Vector3().fromBufferAttribute(posAttr, idx).applyMatrix4(mat);
    const norm = normAttr
      ? new THREE.Vector3().fromBufferAttribute(normAttr, idx).applyMatrix3(normMat).normalize()
      : new THREE.Vector3(0, 1, 0);
    const uv = uvAttr ? new THREE.Vector2().fromBufferAttribute(uvAttr, idx) : new THREE.Vector2(0, 0);
    return { pos, norm, uv };
  };

  const tris = [];
  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      tris.push([readVert(index.getX(i)), readVert(index.getX(i + 1)), readVert(index.getX(i + 2))]);
    }
  } else {
    for (let i = 0; i < posAttr.count; i += 3) {
      tris.push([readVert(i), readVert(i + 1), readVert(i + 2)]);
    }
  }
  return tris;
}

function trianglesToBufferGeometry(tris) {
  const count = tris.length * 3;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);

  let pOff = 0;
  let uOff = 0;
  for (let i = 0; i < tris.length; i++) {
    const tri = tris[i];
    for (let k = 0; k < 3; k++) {
      const v = tri[k];
      positions[pOff] = v.pos.x;
      positions[pOff + 1] = v.pos.y;
      positions[pOff + 2] = v.pos.z;
      normals[pOff] = v.norm.x;
      normals[pOff + 1] = v.norm.y;
      normals[pOff + 2] = v.norm.z;
      uvs[uOff] = v.uv.x;
      uvs[uOff + 1] = v.uv.y;
      pOff += 3;
      uOff += 2;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Builds an interior radial cross-section cap quad matching cake_lower's
 * exact dimensions (y: -0.20..1.40, r: 2.00055).
 */
function buildRadialCapQuad(angle, radius, yMin, yMax, flipNormal) {
  const dirX = Math.sin(angle);
  const dirZ = Math.cos(angle);
  const geo = new THREE.BufferGeometry();

  const nx = flipNormal ? -dirZ : dirZ;
  const nz = flipNormal ? dirX : -dirX;

  const p0 = [0, yMin, 0];
  const p1 = [dirX * radius, yMin, dirZ * radius];
  const p2 = [dirX * radius, yMax, dirZ * radius];
  const p3 = [0, yMax, 0];

  const verts = flipNormal
    ? [...p0, ...p2, ...p1, ...p0, ...p3, ...p2]
    : [...p0, ...p1, ...p2, ...p0, ...p2, ...p3];

  const norms = Array(6)
    .fill([nx, 0, nz])
    .flat();

  // Note: CanvasTexture flipY = true by default -> v = 1 is top of image, v = 0 is bottom
  const uvs = flipNormal
    ? [0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1]
    : [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1];

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Trims cake_upper at y >= cutY (1.40) so its buried bottom overlap (1.10..1.40)
 * never protrudes down into the open slice cavity, and adds a clean downward cap
 * at y = 1.40 under the upper tier.
 */
export function buildUpperTierTrimmedMesh(cakeUpperMesh, cutY = 1.4) {
  if (!cakeUpperMesh) return null;
  const tris = extractLocalTriangles(cakeUpperMesh);
  const upNormal = new THREE.Vector3(0, 1, 0);
  const clipped = clipTriangleListAgainstPlane(tris, upNormal, cutY, true);

  // Downward-facing cap disc at y = cutY matching cake_upper's elliptical footprint (1.5615 x 1.54)
  const capGeo = new THREE.CircleGeometry(1.56, 48);
  capGeo.rotateX(Math.PI / 2); // faces -Y
  capGeo.translate(0, cutY, 0);

  return {
    trimmedGeo: trianglesToBufferGeometry(clipped),
    trimmedMat: cakeUpperMesh.material,
    bottomCapGeo: capGeo,
  };
}

/**
 * Splits lower-tier meshes (cake_lower + lower piping rings) along [SLICE_ANGLE_START, SLICE_ANGLE_END].
 */
export function buildCakeCutMeshes(
  sourceMeshes,
  cakeBounds = { radius: 2.00055, yMin: -0.2, yMax: 1.4 }
) {
  const n1 = new THREE.Vector3(Math.cos(SLICE_ANGLE_START), 0, -Math.sin(SLICE_ANGLE_START));
  const n2 = new THREE.Vector3(-Math.cos(SLICE_ANGLE_END), 0, Math.sin(SLICE_ANGLE_END));

  const remainderParts = [];
  const sliceParts = [];

  sourceMeshes.forEach((mesh) => {
    if (!mesh) return;
    const tris = extractLocalTriangles(mesh);

    const afterN1 = clipTriangleListAgainstPlane(tris, n1, 0, true);
    const insideWedge = clipTriangleListAgainstPlane(afterN1, n2, 0, true);

    const outsideN1 = clipTriangleListAgainstPlane(tris, n1, 0, false);
    const outsideN2 = clipTriangleListAgainstPlane(afterN1, n2, 0, false);
    const outsideWedge = [...outsideN1, ...outsideN2];

    if (outsideWedge.length > 0) {
      remainderParts.push({
        geometry: trianglesToBufferGeometry(outsideWedge),
        material: mesh.material,
      });
    }
    if (insideWedge.length > 0) {
      sliceParts.push({
        geometry: trianglesToBufferGeometry(insideWedge),
        material: mesh.material,
      });
    }
  });

  const { radius, yMin, yMax } = cakeBounds;

  const cakeCapGeos = [
    buildRadialCapQuad(SLICE_ANGLE_START, radius, yMin, yMax, false),
    buildRadialCapQuad(SLICE_ANGLE_END, radius, yMin, yMax, true),
  ];

  const sliceCapGeos = [
    buildRadialCapQuad(SLICE_ANGLE_START, radius, yMin, yMax, true),
    buildRadialCapQuad(SLICE_ANGLE_END, radius, yMin, yMax, false),
  ];

  return {
    remainderParts,
    sliceParts,
    cakeCapGeos,
    sliceCapGeos,
  };
}

export function isPointInSliceSector(x, y, z) {
  if (y > 1.42) return false;
  let ang = Math.atan2(x, z);
  if (ang < 0) ang += Math.PI * 2;
  return ang >= SLICE_ANGLE_START && ang <= SLICE_ANGLE_END;
}
