import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import gsap from 'gsap';

const IMG_W = 2720;
const IMG_H = 1530;
// Exact normalized center of the marble tabletop ellipse measured from garden-bg.png
const TABLE_U = 0.5112;
const TABLE_V = 0.6863;

/**
 * Computes camera target (X, Y) so world (0, 0, 0) stays locked to the
 * center of the painted marble tabletop across desktop, iPad, and mobile.
 */
export function computeTabletopTarget(width, height) {
  if (!width || !height) return { targetX: -0.041, targetY: 0.381 };
  const coverScale = Math.max(width / IMG_W, height / IMG_H);
  const renderedImgW = IMG_W * coverScale;
  const renderedImgH = IMG_H * coverScale;

  const ndcTableX = (2 * TABLE_U - 1) * (renderedImgW / width);
  const ndcTableY = (1 - 2 * TABLE_V) * (renderedImgH / height);

  // Calibrated for fov = 36 deg, distance = 3.15, pitch = 7.06 deg
  const halfHeightAtOrigin = 1.0235;
  return {
    targetX: -ndcTableX * (width / height) * halfHeightAtOrigin,
    targetY: -ndcTableY * halfHeightAtOrigin,
  };
}

export default function CameraChoreographer({ stage, controlsRef }) {
  const { camera, size } = useThree();
  const tlRef = useRef(null);

  useEffect(() => {
    const { targetX, targetY } = computeTabletopTarget(size.width, size.height);
    const isCuttingView = stage === 'cutting' || stage === 'celebration';

    // Keep camera locked cleanly to the tabletop perspective (no jarring shifts)
    const targetPos = isCuttingView
      ? [targetX, targetY + 0.395, 3.04]
      : [targetX, targetY + 0.387, 3.126];

    const lookTarget = [targetX, targetY, 0.0];

    if (tlRef.current) tlRef.current.kill();
    const ctrl = controlsRef?.current;
    const tl = gsap.timeline();

    tl.to(
      camera.position,
      {
        x: targetPos[0],
        y: targetPos[1],
        z: targetPos[2],
        duration: 1.3,
        ease: 'power2.inOut',
      },
      0
    );

    if (ctrl?.target) {
      tl.to(
        ctrl.target,
        {
          x: lookTarget[0],
          y: lookTarget[1],
          z: lookTarget[2],
          duration: 1.3,
          ease: 'power2.inOut',
          onUpdate: () => ctrl.update(),
        },
        0
      );
    }

    tlRef.current = tl;
    return () => {
      tl.kill();
    };
  }, [stage, size.width, size.height, camera, controlsRef]);

  return null;
}
