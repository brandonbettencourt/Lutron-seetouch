import * as THREE from 'three';
import type { KeypadStyle } from '../data/configurations';
import type { GangCount } from '../types';

/** Official NEMA / Lutron center-to-center gang spacing (1 13/16 in = 46.04 mm) */
export const GANG_PITCH_MM = 46.04;

export const DESIGNER_DIMS = {
  width: 74.6, // 2 15/16 in (1-gang)
  height: 119.1, // 4 11/16 in
  depth: 7.6, // 5/16 in
  cornerRadius: 2.4,
  openingWidth: 33.4,
  openingHeight: 66.8,
  openingRadius: 0.9,
} as const;

export const ARCHITECTURAL_DIMS = {
  width: 69.85, // 2 3/4 in (1-gang)
  height: 115.9, // 4 9/16 in
  depth: 7.6, // 5/16 in
  cornerRadius: 0.35,
  openingWidth: 33.2,
  openingHeight: 66.8,
  openingRadius: 0.35,
} as const;

export const KEYPAD_BAY = {
  bezelOuterW: 32.9,
  bezelOuterH: 66.3,
  bayW: 28.5,
  bayH: 62.6,
  buttonWidth: 28.05,
  bezelFrontZ: 7.45,
  cavityBackZ: 5.85,
} as const;

/** Layout constants for RadioRA 3 Sunnata dimmers, switches & fan controls (CAD-matched to hardware) */
export const SUNNATA_BAY = {
  windowW: 28.85,
  windowH: 62.1,
  windowCenterY: 0.0,
  paddleW: 28.35,
  paddleH: 61.6,
  paddleCenterX: 0.0,
  lightBarW: 1.18,
  lightBarH: 56.2,
  /** Horizontal offset inside the centered paddle (inset ~2.5mm from paddle right edge) */
  lightBarLocalX: 11.55,
  fassW: 22.8,
  fassH: 1.9,
  fassCenterY: -31.95,
} as const;

/** Layout constants for RadioRA 2 / RA3 Maestro dimmers, switches & fan controls (CAD-matched to hardware) */
export const MAESTRO_BAY = {
  tapW: 22.5,
  tapH: 60.8,
  tapCenterX: 0.0,
  tapCenterY: 0.5,
  rockerW: 2.15,
  rockerH: 26.5,
  rockerCenterX: 13.85,
  rockerCenterY: -0.35,
  ledColX: -13.65,
  ledColCenterY: 0.35,
  ledColSpan: 25.2,
  fassW: 16.4,
  fassH: 2.1,
  fassCenterY: -31.65,
} as const;

/** Total physical wallplate width in mm for 1–4 gangs */
export function getWallplateWidthMm(
  style: KeypadStyle,
  gangCount: GangCount
): number {
  const base =
    style === 'designer' ? DESIGNER_DIMS.width : ARCHITECTURAL_DIMS.width;
  return base + (gangCount - 1) * GANG_PITCH_MM;
}

/** Center X position (mm) of gang slot `gangIndex` (0..gangCount-1) */
export function getGangCenterX(
  gangIndex: number,
  gangCount: GangCount
): number {
  return (gangIndex - (gangCount - 1) / 2) * GANG_PITCH_MM;
}

function createRoundedRectShape(
  w: number,
  h: number,
  r: number
): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);

  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return shape;
}

function createRoundedRectHoleAt(
  cx: number,
  cy: number,
  w: number,
  h: number,
  r: number
): THREE.Path {
  const path = new THREE.Path();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);

  // Clockwise winding for hole
  path.moveTo(cx - hw + cr, cy - hh);
  path.quadraticCurveTo(cx - hw, cy - hh, cx - hw, cy - hh + cr);
  path.lineTo(cx - hw, cy + hh - cr);
  path.quadraticCurveTo(cx - hw, cy + hh, cx - hw + cr, cy + hh);
  path.lineTo(cx + hw - cr, cy + hh);
  path.quadraticCurveTo(cx + hw, cy + hh, cx + hw, cy + hh - cr);
  path.lineTo(cx + hw, cy - hh + cr);
  path.quadraticCurveTo(cx + hw, cy - hh, cx + hw - cr, cy - hh);
  path.lineTo(cx - hw + cr, cy - hh);
  return path;
}

function createRoundedRectHole(
  w: number,
  h: number,
  r: number
): THREE.Path {
  return createRoundedRectHoleAt(0, 0, w, h, r);
}

/**
 * Re-normalizes extruded geometry planar UVs using a consistent reference scale
 * so brushed metal & satin micro-grain stay uniform across 1–4 gang widths.
 */
function normalizePlanarUVs(
  geom: THREE.BufferGeometry,
  refWidth: number,
  refHeight: number
): void {
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, x / refWidth + 0.5, y / refHeight + 0.5);
  }
  uv.needsUpdate = true;
}

/**
 * Creates the screwless snap-on Lutron 1–4 gang wallplate (Designer Claro/Satin or
 * Architectural Nova T*, plus two-layer Metal wallplate front shell).
 */
export function createWallplateGeometry(
  style: KeypadStyle,
  isMetal: boolean,
  gangCount: GangCount = 1
): THREE.BufferGeometry {
  const dims = style === 'designer' ? DESIGNER_DIMS : ARCHITECTURAL_DIMS;
  const plateWidth = getWallplateWidthMm(style, gangCount);

  const bevelSize = isMetal ? 0.75 : style === 'designer' ? 1.15 : 1.35;
  const bevelThickness = isMetal ? 0.85 : style === 'designer' ? 1.35 : 1.55;
  const bevelSegments = style === 'designer' ? 8 : 3;

  // Metal plates sit on top of a 2.3mm black polycarbonate rear trim adapter
  const plateStartZ = isMetal ? 2.3 : 0.7;
  const targetFrontZ = dims.depth;
  const extrudeDepth = Math.max(
    1.2,
    targetFrontZ - plateStartZ - bevelThickness * 2
  );

  // Pre-compensate outer dimensions & inner cutouts for ExtrudeGeometry bevel expansion
  const shape = createRoundedRectShape(
    plateWidth - bevelSize * 2,
    dims.height - bevelSize * 2,
    Math.max(0.15, dims.cornerRadius - bevelSize * 0.45)
  );

  for (let g = 0; g < gangCount; g++) {
    const cx = getGangCenterX(g, gangCount);
    const hole = createRoundedRectHoleAt(
      cx,
      0,
      dims.openingWidth + bevelSize * 2,
      dims.openingHeight + bevelSize * 2,
      Math.max(0.15, dims.openingRadius + bevelSize * 0.45)
    );
    shape.holes.push(hole);
  }

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: style === 'designer' ? 20 : 8,
  });

  // Position front face accurately at z = targetFrontZ
  geom.translate(0, 0, plateStartZ + bevelThickness);
  // Normalize UVs against 1-gang reference size so grain/brushed metal never stretches
  normalizePlanarUVs(geom, dims.width, dims.height);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates the thin black polycarbonate rear adapter trim visible along the
 * side edges of Lutron Architectural Metal & Stainless Steel 1–4 gang wallplates.
 */
export function createMetalBackTrimGeometry(
  style: KeypadStyle,
  gangCount: GangCount = 1
): THREE.BufferGeometry {
  const dims = style === 'designer' ? DESIGNER_DIMS : ARCHITECTURAL_DIMS;
  const plateWidth = getWallplateWidthMm(style, gangCount);

  const shape = createRoundedRectShape(
    plateWidth - 0.5,
    dims.height - 0.5,
    dims.cornerRadius
  );
  for (let g = 0; g < gangCount; g++) {
    const cx = getGangCenterX(g, gangCount);
    shape.holes.push(
      createRoundedRectHoleAt(
        cx,
        0,
        dims.openingWidth,
        dims.openingHeight,
        dims.openingRadius
      )
    );
  }
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 2.35,
    bevelEnabled: true,
    bevelThickness: 0.2,
    bevelSize: 0.18,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geom.translate(0, 0, 0.35);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates the recessed wallplate sub-plate creating the crisp shadow reveal
 * where the screwless plate meets the painted/papered wall.
 */
export function createSubplateGeometry(
  style: KeypadStyle,
  gangCount: GangCount = 1
): THREE.BufferGeometry {
  const dims = style === 'designer' ? DESIGNER_DIMS : ARCHITECTURAL_DIMS;
  const plateWidth = getWallplateWidthMm(style, gangCount);

  const shape = createRoundedRectShape(
    plateWidth - 2.8,
    dims.height - 2.8,
    Math.max(0.4, dims.cornerRadius - 0.6)
  );
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 1.2,
    bevelEnabled: false,
    curveSegments: 12,
  });
  geom.translate(0, 0, 0.02);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates the flush-recessed seeTouch keypad insert surround frame inside a wallplate
 * opening, leaving a realistic ~0.2mm hairline tolerance seam around its perimeter.
 */
export function createBezelInsertGeometry(
  style: KeypadStyle
): THREE.BufferGeometry {
  const bevel = 0.32;
  const outerR = style === 'designer' ? 0.75 : 0.3;
  const shape = createRoundedRectShape(
    KEYPAD_BAY.bezelOuterW - bevel * 2,
    KEYPAD_BAY.bezelOuterH - bevel * 2,
    Math.max(0.15, outerR)
  );
  shape.holes.push(
    createRoundedRectHole(
      KEYPAD_BAY.bayW + bevel * 2,
      KEYPAD_BAY.bayH + bevel * 2,
      0.5
    )
  );

  const depth = 2.4;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 12,
  });

  geom.translate(0, 0, KEYPAD_BAY.bezelFrontZ - depth - bevel);
  normalizePlanarUVs(geom, KEYPAD_BAY.bezelOuterW, KEYPAD_BAY.bezelOuterH);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates solid horizontal bezel divider bars that fill wide gaps in
 * spaced seeTouch configurations (W3BS, W3BSRL, W3S, W4BS, W4S).
 */
export function createBezelFillerBarGeometry(
  width: number,
  height: number
): THREE.BufferGeometry {
  const bevel = 0.28;
  const shape = createRoundedRectShape(
    width - bevel * 2,
    Math.max(0.4, height - bevel * 2),
    0.22
  );
  const depth = 1.9;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geom.translate(0, 0, KEYPAD_BAY.bezelFrontZ - depth - bevel - 0.05);
  normalizePlanarUVs(geom, width, height);
  geom.computeVertexNormals();
  return geom;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Helper to construct a high-resolution parametric sculpted front surface +
 * molded perimeter side skirts extending back into the chassis cavity.
 */
function buildSculptedPadGeometry(
  width: number,
  height: number,
  segX: number,
  segY: number,
  frontBaseZ: number,
  skirtBackZ: number,
  evalSurfaceZ: (u: number, v: number) => number,
  draft: number = 0.14
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const cols = segX + 1;
  const rows = segY + 1;

  for (let iy = 0; iy < rows; iy++) {
    const v = iy / segY;
    const y = (v - 0.5) * height;
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / segX;
      const x = (u - 0.5) * width;
      const z = frontBaseZ + evalSurfaceZ(u, v);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const addSkirtStrip = (
    frontCoords: Array<[number, number, number]>,
    flipWinding: boolean
  ) => {
    const startIdx = positions.length / 3;
    for (let i = 0; i < frontCoords.length; i++) {
      const [fx, fy, fz] = frontCoords[i];
      const bx = fx * (1 - (draft * 2) / width);
      const by = fy * (1 - (draft * 2) / height);
      positions.push(fx, fy, fz);
      uvs.push(0.02, 0.02);
      positions.push(bx, by, skirtBackZ);
      uvs.push(0.02, 0.02);
    }
    for (let i = 0; i < frontCoords.length - 1; i++) {
      const p0 = startIdx + i * 2;
      const p1 = p0 + 1;
      const p2 = p0 + 2;
      const p3 = p0 + 3;
      if (flipWinding) {
        indices.push(p0, p2, p3);
        indices.push(p0, p3, p1);
      } else {
        indices.push(p0, p3, p2);
        indices.push(p0, p1, p3);
      }
    }
  };

  const bottomEdge: Array<[number, number, number]> = [];
  for (let ix = 0; ix < cols; ix++) {
    const idx = ix * 3;
    bottomEdge.push([positions[idx], positions[idx + 1], positions[idx + 2]]);
  }
  addSkirtStrip(bottomEdge, true);

  const topEdge: Array<[number, number, number]> = [];
  for (let ix = 0; ix < cols; ix++) {
    const idx = (segY * cols + ix) * 3;
    topEdge.push([positions[idx], positions[idx + 1], positions[idx + 2]]);
  }
  addSkirtStrip(topEdge, false);

  const leftEdge: Array<[number, number, number]> = [];
  for (let iy = 0; iy < rows; iy++) {
    const idx = iy * cols * 3;
    leftEdge.push([positions[idx], positions[idx + 1], positions[idx + 2]]);
  }
  addSkirtStrip(leftEdge, false);

  const rightEdge: Array<[number, number, number]> = [];
  for (let iy = 0; iy < rows; iy++) {
    const idx = (iy * cols + segX) * 3;
    rightEdge.push([positions[idx], positions[idx + 1], positions[idx + 2]]);
  }
  addSkirtStrip(rightEdge, true);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Evaluates the iconic Lutron seeTouch upward-angled rounded/pillowed button
 * Z-height (mm above frontBaseZ) at normalized button coordinates (u, v) in [0, 1].
 */
export function evalSeeTouchSurfaceZ(
  u: number,
  v: number,
  width: number,
  height: number,
  maxProtrusion: number
): number {
  const dyBottom = v * height;
  const dyTop = (1 - v) * height;
  const bottomRadius = Math.min(2.15, height * 0.27);
  const topRadius = Math.min(1.55, height * 0.19);

  const tiltSlope = 1.0 - 0.34 * v;
  const pillowV = 1.0 + 0.075 * Math.sin(Math.PI * v);

  const bMask =
    dyBottom < bottomRadius
      ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dyBottom / bottomRadius, 2)))
      : 1.0;
  const tMask =
    dyTop < topRadius
      ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dyTop / topRadius, 2)))
      : 1.0;

  const dxEdge = Math.min(u, 1 - u) * width;
  const sideRadius = Math.min(1.25, width * 0.12);
  const sMask =
    dxEdge < sideRadius
      ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dxEdge / sideRadius, 2)))
      : 1.0;
  const crownU = 0.945 + 0.055 * Math.sin(Math.PI * u);

  const edgeBlend = bMask * tMask * (0.28 + 0.72 * sMask);
  const smoothCorner = smoothstep(0.0, 0.18, edgeBlend);
  const combined = edgeBlend * (0.85 + 0.15 * smoothCorner);

  return maxProtrusion * tiltSlope * pillowV * crownU * combined;
}

/**
 * Generates a high-resolution parametric sculpted Lutron seeTouch button mesh.
 */
export function createSeeTouchButtonGeometry(
  width: number,
  height: number,
  maxProtrusion: number = 3.15
): THREE.BufferGeometry {
  return buildSculptedPadGeometry(
    width,
    height,
    44,
    30,
    KEYPAD_BAY.bezelFrontZ + 0.08,
    KEYPAD_BAY.cavityBackZ + 0.35,
    (u, v) => evalSeeTouchSurfaceZ(u, v, width, height, maxProtrusion)
  );
}

/**
 * Generates a curved pill-shaped translucent LED diffuser lens that conforms
 * directly to the sculpted upward-angled seeTouch button surface on its left side.
 */
export function createLedLensGeometry(
  buttonWidth: number,
  buttonHeight: number,
  maxProtrusion: number = 3.15
): THREE.BufferGeometry {
  const lensW = 1.45;
  const lensH = Math.min(3.55, Math.max(2.55, buttonHeight * 0.34));
  const lensCenterX = -buttonWidth / 2 + 2.95;
  const lensCenterY = 0;

  const frontBaseZ = KEYPAD_BAY.bezelFrontZ + 0.08;
  const shape = createRoundedRectShape(lensW, lensH, lensW * 0.45);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.45,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.08,
    bevelSegments: 2,
    curveSegments: 10,
  });

  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i) + lensCenterX;
    const ly = pos.getY(i) + lensCenterY;
    const lz = pos.getZ(i);
    const u = Math.max(0.01, Math.min(0.99, lx / buttonWidth + 0.5));
    const v = Math.max(0.01, Math.min(0.99, ly / buttonHeight + 0.5));
    const surfZ =
      frontBaseZ +
      evalSeeTouchSurfaceZ(u, v, buttonWidth, buttonHeight, maxProtrusion);
    const mappedZ = surfZ - 0.32 + lz;
    pos.setXYZ(i, lx, ly, mappedZ);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

// =============================================================================
// RADIORA 3 SUNNATA® GEOMETRY (PRO Dimmer, Switch, Fan Control)
// =============================================================================

/**
 * Slim symmetric flush decorator insert bezel frame for RadioRA 3 Sunnata controls.
 */
export function createSunnataFrameGeometry(): THREE.BufferGeometry {
  const bevel = 0.2;
  const shape = createRoundedRectShape(
    KEYPAD_BAY.bezelOuterW - bevel * 2,
    KEYPAD_BAY.bezelOuterH - bevel * 2,
    0.72
  );
  shape.holes.push(
    createRoundedRectHoleAt(
      0,
      SUNNATA_BAY.windowCenterY,
      SUNNATA_BAY.windowW + bevel * 2,
      SUNNATA_BAY.windowH + bevel * 2,
      0.35
    )
  );
  const depth = 2.4;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geom.translate(0, 0, KEYPAD_BAY.bezelFrontZ - depth - bevel);
  normalizePlanarUVs(geom, KEYPAD_BAY.bezelOuterW, KEYPAD_BAY.bezelOuterH);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Subtle recessed FASS (Front Accessible Service Switch) pull-out tab centered
 * along the bottom lip of Sunnata & Maestro frames.
 */
export function createFassTabGeometry(
  width: number,
  height: number
): THREE.BufferGeometry {
  const bevel = 0.14;
  const shape = createRoundedRectShape(
    width - bevel * 2,
    height - bevel * 2,
    0.22
  );
  const depth = 0.55;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geom.translate(0, 0, KEYPAD_BAY.bezelFrontZ - depth + 0.04);
  normalizePlanarUVs(geom, width, height);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Evaluates the signature Lutron Sunnata full-width decorator rocker surface height
 * (mm above local z = 0 pivot plane) with crisp perimeter micro-chamfer and
 * subtle bi-planar architectural fold across the horizontal midline (v = 0.5).
 */
export function evalSunnataPaddleZ(
  u: number,
  v: number,
  width: number,
  height: number
): number {
  const maxProtrusion = 2.15;
  const dxEdge = Math.min(u, 1 - u) * width;
  const dyEdge = Math.min(v, 1 - v) * height;
  const edgeR = 0.65;

  const xMask =
    dxEdge < edgeR
      ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dxEdge / edgeR, 2)))
      : 1.0;
  const yMask =
    dyEdge < edgeR
      ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dyEdge / edgeR, 2)))
      : 1.0;

  // Signature Sunnata crisp horizontal rocker contour:
  // Upper half & lower half meet at a subtle gentle architectural valley right at v = 0.5,
  // giving the distinctive subtle two-plane light reflection seen on real Sunnata paddles.
  const dv = v - 0.5;
  const smoothAbsDv = Math.sqrt(dv * dv + 0.0018) - Math.sqrt(0.0018);
  const biPlanarProfile = 0.84 + 0.34 * smoothAbsDv;
  const crownU = 0.985 + 0.015 * Math.sin(Math.PI * u);

  return maxProtrusion * biPlanarProfile * crownU * xMask * yMask;
}

/**
 * Sculpted RadioRA 3 Sunnata full-width decorator rocker paddle.
 * Built in local paddle coordinates around z = 0 so tilting around X looks physically exact.
 */
export function createSunnataPaddleGeometry(
  width: number = SUNNATA_BAY.paddleW,
  height: number = SUNNATA_BAY.paddleH
): THREE.BufferGeometry {
  return buildSculptedPadGeometry(
    width,
    height,
    38,
    56,
    0.1,
    -2.1,
    (u, v) => evalSunnataPaddleZ(u, v, width, height),
    0.1
  );
}

/**
 * Sleek flush translucent polycarbonate touch light bar embedded directly inside
 * the right side of the Sunnata paddle, subdivided along Y so it hugs the paddle's
 * bi-planar rocker contour seamlessly across the horizontal midline.
 */
export function createSunnataLightBarSegmentGeometry(
  width: number = SUNNATA_BAY.lightBarW,
  height: number = SUNNATA_BAY.lightBarH
): THREE.BufferGeometry {
  const segX = 8;
  const segY = 48;
  const cols = segX + 1;
  const rows = segY + 1;
  const radius = width / 2;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy < rows; iy++) {
    const vBar = iy / segY;
    const ly = (vBar - 0.5) * height;
    const distFromEnd = Math.min(vBar * height, (1 - vBar) * height);
    const capScale =
      distFromEnd < radius
        ? Math.sqrt(Math.max(0.04, 1 - Math.pow(1 - distFromEnd / radius, 2)))
        : 1.0;

    for (let ix = 0; ix < cols; ix++) {
      const uBar = ix / segX;
      const dx = (uBar - 0.5) * width * capScale;
      const lx = SUNNATA_BAY.lightBarLocalX + dx;

      const uPad = Math.max(
        0.01,
        Math.min(0.99, lx / SUNNATA_BAY.paddleW + 0.5)
      );
      const vPad = Math.max(
        0.01,
        Math.min(0.99, ly / SUNNATA_BAY.paddleH + 0.5)
      );
      const surfZ =
        0.1 +
        evalSunnataPaddleZ(uPad, vPad, SUNNATA_BAY.paddleW, SUNNATA_BAY.paddleH);

      // Subtle convex lens crown (~0.10mm proud at center, flush at edges into paddle)
      const lensCrown =
        0.03 + 0.09 * Math.sin(Math.PI * uBar) * capScale;
      positions.push(lx, ly, surfZ + lensCrown);
      uvs.push(uBar, vBar);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// =============================================================================
// RADIORA 2 / RA3 MAESTRO® GEOMETRY (PRO Dimmer, Switch, Fan Control)
// =============================================================================

/**
 * Flush surround frame for Lutron Maestro controls.
 * Features a large centered tap-switch window flanked symmetrically by a slim
 * left LED strip and (on Dimmer/Fan) a slender vertical right dimming rocker slot.
 */
export function createMaestroFrameGeometry(
  hasRocker: boolean
): THREE.BufferGeometry {
  const bevel = 0.2;
  const shape = createRoundedRectShape(
    KEYPAD_BAY.bezelOuterW - bevel * 2,
    KEYPAD_BAY.bezelOuterH - bevel * 2,
    0.72
  );

  // Centered tap paddle cutout with crisp hairline seam
  shape.holes.push(
    createRoundedRectHoleAt(
      MAESTRO_BAY.tapCenterX,
      MAESTRO_BAY.tapCenterY,
      MAESTRO_BAY.tapW + 0.45 + bevel * 2,
      MAESTRO_BAY.tapH + 0.45 + bevel * 2,
      0.3
    )
  );

  // Slender right vertical dimming / fan-speed rocker cutout (Dimmer & Fan only)
  if (hasRocker) {
    shape.holes.push(
      createRoundedRectHoleAt(
        MAESTRO_BAY.rockerCenterX,
        MAESTRO_BAY.rockerCenterY,
        MAESTRO_BAY.rockerW + 0.42 + bevel * 2,
        MAESTRO_BAY.rockerH + 0.42 + bevel * 2,
        0.35
      )
    );
  }

  const depth = 2.4;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geom.translate(0, 0, KEYPAD_BAY.bezelFrontZ - depth - bevel);
  normalizePlanarUVs(geom, KEYPAD_BAY.bezelOuterW, KEYPAD_BAY.bezelOuterH);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Iconic Lutron Maestro centered flat tap switch paddle with crisp micro-chamfered edges.
 * Depresses straight inward along Z on tap.
 */
export function createMaestroTapPaddleGeometry(
  width: number = MAESTRO_BAY.tapW,
  height: number = MAESTRO_BAY.tapH
): THREE.BufferGeometry {
  const maxProtrusion = 1.65;
  return buildSculptedPadGeometry(
    width,
    height,
    32,
    46,
    KEYPAD_BAY.bezelFrontZ + 0.05,
    KEYPAD_BAY.cavityBackZ + 0.3,
    (u, v) => {
      const dxEdge = Math.min(u, 1 - u) * width;
      const dyEdge = Math.min(v, 1 - v) * height;
      const edgeR = 0.55;

      const xMask =
        dxEdge < edgeR
          ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dxEdge / edgeR, 2)))
          : 1.0;
      const yMask =
        dyEdge < edgeR
          ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dyEdge / edgeR, 2)))
          : 1.0;

      // Real Maestro tap switch is remarkably crisp and flat with a barely perceptible sheen crown
      const crownU = 0.985 + 0.015 * Math.sin(Math.PI * u);
      const crownV = 0.99 + 0.01 * Math.sin(Math.PI * v);
      return maxProtrusion * crownU * crownV * xMask * yMask;
    },
    0.1
  );
}

/**
 * Slender vertical right-side dimming / fan-speed rocker for Lutron Maestro.
 * Built in local Z around the bezel front plane so top/bottom clicks tilt cleanly around X.
 */
export function createMaestroRockerGeometry(
  width: number = MAESTRO_BAY.rockerW,
  height: number = MAESTRO_BAY.rockerH
): THREE.BufferGeometry {
  const maxProtrusion = 1.95;
  return buildSculptedPadGeometry(
    width,
    height,
    12,
    28,
    0.08,
    -1.9,
    (u, v) => {
      const dxEdge = Math.min(u, 1 - u) * width;
      const dyEdge = Math.min(v, 1 - v) * height;
      const edgeRx = 0.42;
      const edgeRy = 0.55;

      const xMask =
        dxEdge < edgeRx
          ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dxEdge / edgeRx, 2)))
          : 1.0;
      const yMask =
        dyEdge < edgeRy
          ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dyEdge / edgeRy, 2)))
          : 1.0;

      // Subtle architectural rocker profile: slightly proud toward top & bottom ends
      const dCenter = Math.abs(v - 0.5) * 2;
      const saddle = 0.8 + 0.2 * Math.pow(dCenter, 1.4);
      const crownU = 0.93 + 0.07 * Math.sin(Math.PI * u);
      return maxProtrusion * saddle * crownU * xMask * yMask;
    },
    0.06
  );
}

/**
 * Tiny flush circular pinpoint emerald-green status LED lens for Maestro's
 * left indicator column (7 round pinpoint LEDs on Dimmer/Fan, 1 LED on Switch).
 */
export function createMaestroLedPipGeometry(): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(0.41, 0.44, 0.48, 16);
  // Orient cylinder axis along +Z (facing out of the wallplate)
  geom.rotateX(Math.PI / 2);
  // Slightly proud of the bezel front face (~0.08mm) like real flush light pipes
  geom.translate(0, 0, KEYPAD_BAY.bezelFrontZ - 0.16);
  geom.computeVertexNormals();
  return geom;
}
