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

/** Layout constants for RadioRA 3 Sunnata dimmers, switches & fan controls */
export const SUNNATA_BAY = {
  windowW: 28.6,
  windowH: 60.4,
  windowCenterY: 1.1,
  paddleW: 24.4,
  paddleH: 59.4,
  paddleCenterX: -1.9,
  lightBarW: 2.35,
  lightBarH: 58.6,
  lightBarCenterX: 12.15,
  fassW: 10.6,
  fassH: 1.85,
  fassCenterY: -31.1,
} as const;

/** Layout constants for RadioRA 2 / RA3 Maestro dimmers, switches & fan controls */
export const MAESTRO_BAY = {
  windowCenterY: 1.15,
  // Dimmer & Fan (with right-side vertical Raise/Lower rocker)
  dimmerTapW: 17.6,
  dimmerTapCenterX: -0.35,
  // Switch (no right rocker — wider clean tap switch)
  switchTapW: 22.8,
  switchTapCenterX: 2.1,
  tapH: 54.6,
  rockerW: 4.35,
  rockerH: 34.4,
  rockerCenterX: 11.65,
  ledColX: -11.95,
  fassW: 11.2,
  fassH: 2.0,
  fassCenterY: -30.9,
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
 * Flush decorator insert bezel frame for RadioRA 3 Sunnata controls.
 * Slightly thicker bottom rail accommodates the recessed FASS service pull-tab.
 */
export function createSunnataFrameGeometry(): THREE.BufferGeometry {
  const bevel = 0.28;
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
      0.45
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
 * Subtle recessed FASS (Front Accessible Service Switch) pull-out tab centered
 * along the bottom lip of Sunnata & Maestro frames.
 */
export function createFassTabGeometry(
  width: number,
  height: number
): THREE.BufferGeometry {
  const bevel = 0.16;
  const shape = createRoundedRectShape(
    width - bevel * 2,
    height - bevel * 2,
    0.25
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
  geom.translate(0, 0, KEYPAD_BAY.bezelFrontZ - depth + 0.05);
  normalizePlanarUVs(geom, width, height);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Sculpted RadioRA 3 Sunnata contoured decorator rocker paddle.
 * Features crisp architectural chamfered perimeter, gentle ergonomic vertical
 * sweep, and full side skirts extending back into the dark bezel recess.
 * Centered at Z=0 around its pivot plane so tilting around X looks physically exact.
 */
export function createSunnataPaddleGeometry(
  width: number = SUNNATA_BAY.paddleW,
  height: number = SUNNATA_BAY.paddleH
): THREE.BufferGeometry {
  const maxProtrusion = 2.55;
  // Built in local paddle coordinates where z = 0 is the bezel front plane
  return buildSculptedPadGeometry(
    width,
    height,
    36,
    48,
    0.15,
    -2.1,
    (u, v) => {
      const dxEdge = Math.min(u, 1 - u) * width;
      const dyEdge = Math.min(v, 1 - v) * height;
      const edgeR = 1.15;

      const xMask =
        dxEdge < edgeR
          ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dxEdge / edgeR, 2)))
          : 1.0;
      const yMask =
        dyEdge < edgeR
          ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dyEdge / edgeR, 2)))
          : 1.0;

      // Subtle architectural ergonomic contour: gently fuller near top/bottom,
      // barely perceptible graceful pillow across the face
      const crownU = 0.96 + 0.04 * Math.sin(Math.PI * u);
      const subtleSweepV = 0.965 + 0.035 * Math.cos((v - 0.5) * Math.PI * 1.15);
      const edgeBlend = xMask * yMask;
      return maxProtrusion * crownU * subtleSweepV * edgeBlend;
    },
    0.12
  );
}

/**
 * Translucent frosted polycarbonate lens segment for the Sunnata vertical
 * LED touch light bar on the right edge of the paddle.
 */
export function createSunnataLightBarSegmentGeometry(
  width: number,
  height: number
): THREE.BufferGeometry {
  const bevel = 0.24;
  const shape = createRoundedRectShape(
    Math.max(0.5, width - bevel * 2),
    Math.max(0.5, height - bevel * 2),
    Math.min(0.45, width * 0.28)
  );
  const depth = 1.5;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  });
  // Front face sits subtly proud (~0.95mm) above bezel front plane, flush with paddle edge
  geom.translate(0, 0, KEYPAD_BAY.bezelFrontZ - depth + 0.72);
  normalizePlanarUVs(geom, width, height);
  geom.computeVertexNormals();
  return geom;
}

// =============================================================================
// RADIORA 2 / RA3 MAESTRO® GEOMETRY (PRO Dimmer, Switch, Fan Control)
// =============================================================================

/**
 * Flush surround frame for Lutron Maestro controls.
 * Leaves a clean central recess for the tap switch (+ right vertical rocker on Dimmer/Fan)
 * while providing a solid flush left column for the emerald green status LEDs.
 */
export function createMaestroFrameGeometry(
  hasRocker: boolean
): THREE.BufferGeometry {
  const bevel = 0.28;
  const shape = createRoundedRectShape(
    KEYPAD_BAY.bezelOuterW - bevel * 2,
    KEYPAD_BAY.bezelOuterH - bevel * 2,
    0.72
  );

  // Tap paddle cutout
  const tapW = hasRocker ? MAESTRO_BAY.dimmerTapW : MAESTRO_BAY.switchTapW;
  const tapX = hasRocker
    ? MAESTRO_BAY.dimmerTapCenterX
    : MAESTRO_BAY.switchTapCenterX;

  shape.holes.push(
    createRoundedRectHoleAt(
      tapX,
      MAESTRO_BAY.windowCenterY,
      tapW + 0.9 + bevel * 2,
      MAESTRO_BAY.tapH + 0.9 + bevel * 2,
      0.55
    )
  );

  // Right vertical dimming / fan-speed rocker cutout (Dimmer & Fan only)
  if (hasRocker) {
    shape.holes.push(
      createRoundedRectHoleAt(
        MAESTRO_BAY.rockerCenterX,
        MAESTRO_BAY.windowCenterY,
        MAESTRO_BAY.rockerW + 0.85 + bevel * 2,
        MAESTRO_BAY.rockerH + 0.85 + bevel * 2,
        0.5
      )
    );
  }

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
 * Iconic Lutron Maestro flat-pillowed tap switch paddle.
 * Depresses straight inward along Z on tap.
 */
export function createMaestroTapPaddleGeometry(
  width: number,
  height: number = MAESTRO_BAY.tapH
): THREE.BufferGeometry {
  const maxProtrusion = 2.05;
  return buildSculptedPadGeometry(
    width,
    height,
    30,
    42,
    KEYPAD_BAY.bezelFrontZ + 0.08,
    KEYPAD_BAY.cavityBackZ + 0.3,
    (u, v) => {
      const dxEdge = Math.min(u, 1 - u) * width;
      const dyEdge = Math.min(v, 1 - v) * height;
      const edgeR = 1.25;

      const xMask =
        dxEdge < edgeR
          ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dxEdge / edgeR, 2)))
          : 1.0;
      const yMask =
        dyEdge < edgeR
          ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dyEdge / edgeR, 2)))
          : 1.0;

      // Clean smooth flat-pillowed Lutron Maestro face
      const crownU = 0.94 + 0.06 * Math.sin(Math.PI * u);
      const crownV = 0.95 + 0.05 * Math.sin(Math.PI * v);
      return maxProtrusion * crownU * crownV * xMask * yMask;
    },
    0.12
  );
}

/**
 * Slender vertical right-side dimming / fan-speed rocker for Lutron Maestro.
 * Built in local Z around the bezel front plane so top/bottom clicks tilt cleanly around X.
 * Gently concave at center, rising toward top (▲) and bottom (▼) finger tips.
 */
export function createMaestroRockerGeometry(
  width: number = MAESTRO_BAY.rockerW,
  height: number = MAESTRO_BAY.rockerH
): THREE.BufferGeometry {
  const maxProtrusion = 2.45;
  return buildSculptedPadGeometry(
    width,
    height,
    14,
    32,
    0.12,
    -1.9,
    (u, v) => {
      const dxEdge = Math.min(u, 1 - u) * width;
      const dyEdge = Math.min(v, 1 - v) * height;
      const edgeRx = 0.65;
      const edgeRy = 0.95;

      const xMask =
        dxEdge < edgeRx
          ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dxEdge / edgeRx, 2)))
          : 1.0;
      const yMask =
        dyEdge < edgeRy
          ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - dyEdge / edgeRy, 2)))
          : 1.0;

      // Subtle ergonomic rocker saddle: higher at top & bottom ends, slight dip at center
      const dCenter = Math.abs(v - 0.5) * 2; // 0 at center, 1 at ends
      const saddle = 0.72 + 0.28 * Math.pow(dCenter, 1.35);
      const crownU = 0.92 + 0.08 * Math.sin(Math.PI * u);
      return maxProtrusion * saddle * crownU * xMask * yMask;
    },
    0.08
  );
}

/**
 * Tiny flush emerald-green status LED lens pip for Maestro's left indicator column
 * (7 LEDs on Dimmer/Fan, 1 LED on Switch).
 */
export function createMaestroLedPipGeometry(): THREE.BufferGeometry {
  const w = 1.25;
  const h = 2.15;
  const shape = createRoundedRectShape(w, h, w * 0.45);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.4,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Flush with front of Maestro bezel frame, proud by ~0.12mm
  geom.translate(0, 0, KEYPAD_BAY.bezelFrontZ - 0.34);
  geom.computeVertexNormals();
  return geom;
}
