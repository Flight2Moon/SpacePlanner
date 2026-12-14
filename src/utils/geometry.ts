import { CollisionInfo, PlacedItem, RoomConfig, UnitType, WallOpening } from '../types/space';

export interface Point2D {
  x: number;
  z: number;
}

export function formatLength(cm: number, unit: UnitType): string {
  if (unit === 'm') return `${(cm / 100).toFixed(2)}m`;
  if (unit === 'mm') return `${Math.round(cm * 10)}mm`;
  return `${Math.round(cm)}cm`;
}

export function formatArea(widthCm: number, depthCm: number): { sqm: string; pyeong: string } {
  const sqm = (widthCm * depthCm) / 10000;
  const pyeong = sqm / 3.305785;
  return {
    sqm: sqm.toFixed(2),
    pyeong: pyeong.toFixed(1),
  };
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Returns the 4 corners of an oriented furniture item in room coordinates (cm). */
export function getItemCorners(item: PlacedItem): Point2D[] {
  const rad = degToRad(item.rotation);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = item.width / 2;
  const hd = item.depth / 2;

  const local: Point2D[] = [
    { x: -hw, z: -hd },
    { x: hw, z: -hd },
    { x: hw, z: hd },
    { x: -hw, z: hd },
  ];

  return local.map((p) => ({
    x: item.x + p.x * cos - p.z * sin,
    z: item.z + p.x * sin + p.z * cos,
  }));
}

/** Separating Axis Theorem (SAT) test for two convex polygons in 2D. */
function polygonsIntersect(a: Point2D[], b: Point2D[]): boolean {
  const polys = [a, b];
  for (let pIdx = 0; pIdx < polys.length; pIdx++) {
    const poly = polys[pIdx];
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const axis = { x: -(p2.z - p1.z), z: p2.x - p1.x };
      const len = Math.hypot(axis.x, axis.z);
      if (len < 1e-6) continue;
      axis.x /= len;
      axis.z /= len;

      let minA = Infinity;
      let maxA = -Infinity;
      for (const pt of a) {
        const proj = pt.x * axis.x + pt.z * axis.z;
        if (proj < minA) minA = proj;
        if (proj > maxA) maxA = proj;
      }

      let minB = Infinity;
      let maxB = -Infinity;
      for (const pt of b) {
        const proj = pt.x * axis.x + pt.z * axis.z;
        if (proj < minB) minB = proj;
        if (proj > maxB) maxB = proj;
      }

      // Allow 1.5 cm tolerance so touching furniture doesn't false-positive
      if (maxA <= minB + 1.5 || maxB <= minA + 1.5) {
        return false;
      }
    }
  }
  return true;
}

/** Check if vertical ranges of two items overlap (e.g., monitor on desk should NOT collide). */
function verticalRangesOverlap(a: PlacedItem, b: PlacedItem): boolean {
  const aMin = a.elevation;
  const aMax = a.elevation + a.height;
  const bMin = b.elevation;
  const bMax = b.elevation + b.height;
  return aMin < bMax - 2 && bMin < aMax - 2;
}

export interface DoorLeafGeometry {
  hinge: Point2D;
  radius: number;
  closedAngle: number;
  maxSweepAngle: number; // signed radians
  currentAngle: number;
}

/** Computes exact 2D hinge position, sweep radius, and angles for any door/opening. */
export function getDoorLeaves(opening: WallOpening, room: RoomConfig): DoorLeafGeometry[] {
  if (opening.type === 'window' || opening.type === 'sliding') {
    return [];
  }

  const maxRad = degToRad(opening.maxOpenAngle || 90);
  const ratio = Math.max(0, Math.min(1, opening.openRatio));

  // Wall coordinate system:
  // north: z = 0, tangent = (+1, 0), inward = (0, +1)
  // south: z = room.depth, tangent = (+1, 0), inward = (0, -1)
  // west:  x = 0, tangent = (0, +1), inward = (+1, 0)
  // east:  x = room.width, tangent = (0, +1), inward = (-1, 0)
  let pStart: Point2D;
  let pEnd: Point2D;
  let inwardDir: Point2D;

  const halfW = opening.width / 2;
  if (opening.wall === 'north') {
    pStart = { x: opening.offset - halfW, z: 0 };
    pEnd = { x: opening.offset + halfW, z: 0 };
    inwardDir = { x: 0, z: 1 };
  } else if (opening.wall === 'south') {
    pStart = { x: opening.offset - halfW, z: room.depth };
    pEnd = { x: opening.offset + halfW, z: room.depth };
    inwardDir = { x: 0, z: -1 };
  } else if (opening.wall === 'west') {
    pStart = { x: 0, z: opening.offset - halfW };
    pEnd = { x: 0, z: opening.offset + halfW };
    inwardDir = { x: 1, z: 0 };
  } else {
    pStart = { x: room.width, z: opening.offset - halfW };
    pEnd = { x: room.width, z: opening.offset + halfW };
    inwardDir = { x: -1, z: 0 };
  }

  const swingSign = opening.swingDirection === 'inward' ? 1 : -1;
  const targetDir = { x: inwardDir.x * swingSign, z: inwardDir.z * swingSign };

  const makeLeaf = (hinge: Point2D, latch: Point2D, radius: number): DoorLeafGeometry => {
    const dx = latch.x - hinge.x;
    const dz = latch.z - hinge.z;
    const closedAngle = Math.atan2(dz, dx);

    // Cross product to decide whether rotating +angle or -angle moves toward targetDir
    const cross = dx * targetDir.z - dz * targetDir.x;
    const dir = cross >= 0 ? 1 : -1;
    const maxSweepAngle = dir * maxRad;
    return {
      hinge,
      radius,
      closedAngle,
      maxSweepAngle,
      currentAngle: closedAngle + maxSweepAngle * ratio,
    };
  };

  if (opening.type === 'double') {
    const mid = { x: (pStart.x + pEnd.x) / 2, z: (pStart.z + pEnd.z) / 2 };
    return [
      makeLeaf(pStart, mid, opening.width / 2),
      makeLeaf(pEnd, mid, opening.width / 2),
    ];
  }

  if (opening.type === 'folding') {
    const radius = opening.width * 0.5;
    if (opening.hingeSide === 'left') {
      return [makeLeaf(pStart, pEnd, radius)];
    }
    return [makeLeaf(pEnd, pStart, radius)];
  }

  // Single swing door
  if (opening.hingeSide === 'left') {
    return [makeLeaf(pStart, pEnd, opening.width)];
  }
  return [makeLeaf(pEnd, pStart, opening.width)];
}

/** Approximate a door's full swing sector as a polygon to check furniture obstruction. */
function getDoorSwingSectorPolygon(leaf: DoorLeafGeometry, segments = 10): Point2D[] {
  const pts: Point2D[] = [leaf.hinge];
  // Shrink slightly by 2cm to avoid false positives right at the wall edge
  const r = Math.max(5, leaf.radius - 2);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = leaf.closedAngle + leaf.maxSweepAngle * t;
    pts.push({
      x: leaf.hinge.x + Math.cos(a) * r,
      z: leaf.hinge.z + Math.sin(a) * r,
    });
  }
  return pts;
}

/** Detects item-item collisions, out-of-bounds items, and door-swing obstructions. */
export function detectCollisions(
  room: RoomConfig,
  items: PlacedItem[],
  openings: WallOpening[]
): CollisionInfo {
  const itemCollisions = new Set<string>();
  const doorBlockedItems = new Set<string>();
  const blockedDoors = new Set<string>();
  const outOfBoundsItems = new Set<string>();

  const cornersMap = new Map<string, Point2D[]>();
  for (const item of items) {
    const corners = getItemCorners(item);
    cornersMap.set(item.id, corners);

    // Out-of-bounds check (tolerance 2cm)
    const oob = corners.some(
      (c) => c.x < -2 || c.x > room.width + 2 || c.z < -2 || c.z > room.depth + 2
    );
    if (oob) outOfBoundsItems.add(item.id);
  }

  // Item-to-item collision
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (!verticalRangesOverlap(a, b)) continue;
      if (polygonsIntersect(cornersMap.get(a.id)!, cornersMap.get(b.id)!)) {
        itemCollisions.add(a.id);
        itemCollisions.add(b.id);
      }
    }
  }

  // Door swing obstruction check (only inward doors can collide with interior furniture)
  for (const opening of openings) {
    if (opening.type === 'window' || opening.type === 'sliding') continue;
    if (opening.swingDirection !== 'inward') continue;

    const leaves = getDoorLeaves(opening, room);
    for (const leaf of leaves) {
      const sectorPoly = getDoorSwingSectorPolygon(leaf);
      for (const item of items) {
        // Items mounted above the door height don't block the door
        if (item.elevation >= opening.height - 2) continue;
        if (polygonsIntersect(sectorPoly, cornersMap.get(item.id)!)) {
          doorBlockedItems.add(item.id);
          blockedDoors.add(opening.id);
        }
      }
    }
  }

  return { itemCollisions, doorBlockedItems, blockedDoors, outOfBoundsItems };
}

export function getWallLength(wall: WallOpening['wall'], room: RoomConfig): number {
  return wall === 'north' || wall === 'south' ? room.width : room.depth;
}

export function clampOpeningOffset(opening: WallOpening, room: RoomConfig): number {
  const wallLen = getWallLength(opening.wall, room);
  const halfW = opening.width / 2;
  return Math.max(halfW + 5, Math.min(wallLen - halfW - 5, opening.offset));
}
