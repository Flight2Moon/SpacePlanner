import { CollisionInfo, PlacedItem, Point2D, RoomConfig, UnitType, WallOpening } from '../types/space';

export type { Point2D };

/** Returns the room's closed floor polygon (custom polygon if set, otherwise standard rectangle). */
export function getRoomPolygon(room: RoomConfig): Point2D[] {
  if (room.polygon && room.polygon.length >= 3) {
    return room.polygon;
  }
  return [
    { x: 0, z: 0 },
    { x: room.width, z: 0 },
    { x: room.width, z: room.depth },
    { x: 0, z: room.depth },
  ];
}

export function isCustomPolygonRoom(room: RoomConfig): boolean {
  return Boolean(room.polygon && room.polygon.length >= 3);
}

/** Shoelace formula area in cm² for any simple polygon. */
export function getPolygonAreaCm2(poly: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return Math.abs(sum) / 2;
}

/** Ray-casting point-in-polygon check with small edge tolerance. */
export function isPointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;

    // On-edge tolerance (~2.5cm)
    const segLen = Math.hypot(xj - xi, zj - zi);
    if (segLen > 1e-4) {
      const t = Math.max(0, Math.min(1, ((pt.x - xi) * (xj - xi) + (pt.z - zi) * (zj - zi)) / (segLen * segLen)));
      const px = xi + t * (xj - xi);
      const pz = zi + t * (zj - zi);
      if (Math.hypot(pt.x - px, pt.z - pz) <= 2.5) return true;
    }

    const intersect =
      zi > pt.z !== zj > pt.z &&
      pt.x < ((xj - xi) * (pt.z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export type FloorShapePreset = 'rect' | 'l-shape' | 'u-shape' | 't-shape' | 'apt-entry';

export function buildFloorShapePreset(preset: FloorShapePreset, w: number, d: number): Point2D[] | undefined {
  if (preset === 'rect') return undefined;
  if (preset === 'l-shape') {
    return [
      { x: 0, z: 0 },
      { x: w, z: 0 },
      { x: w, z: Math.round(d * 0.52) },
      { x: Math.round(w * 0.52), z: Math.round(d * 0.52) },
      { x: Math.round(w * 0.52), z: d },
      { x: 0, z: d },
    ];
  }
  if (preset === 'u-shape') {
    return [
      { x: 0, z: 0 },
      { x: w, z: 0 },
      { x: w, z: d },
      { x: Math.round(w * 0.72), z: d },
      { x: Math.round(w * 0.72), z: Math.round(d * 0.48) },
      { x: Math.round(w * 0.28), z: Math.round(d * 0.48) },
      { x: Math.round(w * 0.28), z: d },
      { x: 0, z: d },
    ];
  }
  if (preset === 't-shape') {
    return [
      { x: 0, z: 0 },
      { x: w, z: 0 },
      { x: w, z: Math.round(d * 0.45) },
      { x: Math.round(w * 0.72), z: Math.round(d * 0.45) },
      { x: Math.round(w * 0.72), z: d },
      { x: Math.round(w * 0.28), z: d },
      { x: Math.round(w * 0.28), z: Math.round(d * 0.45) },
      { x: 0, z: Math.round(d * 0.45) },
    ];
  }
  // Apartment with entrance foyer / balcony notch
  return [
    { x: 0, z: 0 },
    { x: Math.round(w * 0.75), z: 0 },
    { x: Math.round(w * 0.75), z: Math.round(d * 0.2) },
    { x: w, z: Math.round(d * 0.2) },
    { x: w, z: d },
    { x: Math.round(w * 0.28), z: d },
    { x: Math.round(w * 0.28), z: Math.round(d * 0.8) },
    { x: 0, z: Math.round(d * 0.8) },
  ];
}

export function formatLength(cm: number, unit: UnitType): string {
  if (unit === 'm') return `${(cm / 100).toFixed(2)}m`;
  if (unit === 'mm') return `${Math.round(cm * 10)}mm`;
  return `${Math.round(cm)}cm`;
}

export function formatArea(widthCm: number, depthCm: number, polygon?: Point2D[]): { sqm: string; pyeong: string } {
  const areaCm2 = polygon && polygon.length >= 3 ? getPolygonAreaCm2(polygon) : widthCm * depthCm;
  const sqm = areaCm2 / 10000;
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

  const roomPoly = getRoomPolygon(room);
  const cornersMap = new Map<string, Point2D[]>();
  for (const item of items) {
    const corners = getItemCorners(item);
    cornersMap.set(item.id, corners);

    // Out-of-bounds check against custom room polygon (or rectangle)
    const oob = corners.some((c) => !isPointInPolygon(c, roomPoly));
    if (oob) outOfBoundsItems.add(item.id);
  }

  // Item-to-item collision
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      // Rugs lie flat under furniture without colliding
      if (isRugItem(a) || isRugItem(b)) continue;
      // Chairs sliding under desks/tables are natural legroom overlap, not collisions!
      if (
        (isTuckableChair(a) && isDeskOrTable(b)) ||
        (isTuckableChair(b) && isDeskOrTable(a))
      ) {
        continue;
      }
      // Small props/books placed inside bookshelf shelves should not collide with the bookshelf
      if (
        (a.archetype === 'bookshelf' && isStackableProp(b)) ||
        (b.archetype === 'bookshelf' && isStackableProp(a))
      ) {
        continue;
      }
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
        // Flat floor rugs and high ceiling/wall items don't block doors
        if (isRugItem(item)) continue;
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

// ======================== COZY DECOR, STACKING & CHAIR TUCK HELPERS ========================

export function isRugItem(item: Pick<PlacedItem, 'archetype'>): boolean {
  return item.archetype === 'rug-rect' || item.archetype === 'rug-round';
}

export function isDeskOrTable(item: Pick<PlacedItem, 'archetype'>): boolean {
  return item.archetype.startsWith('desk-') || item.archetype === 'kitchen-island';
}

export function isTuckableChair(item: Pick<PlacedItem, 'archetype'>): boolean {
  return (
    item.archetype === 'chair-office' ||
    item.archetype === 'chair-gaming' ||
    item.archetype === 'chair-dining' ||
    item.archetype === 'chair-stool' ||
    item.archetype === 'chair-bench'
  );
}

export function isStackableProp(item: Pick<PlacedItem, 'archetype'>): boolean {
  return (
    item.archetype === 'monitor-pc' ||
    item.archetype === 'pc-tower' ||
    item.archetype === 'laptop' ||
    item.archetype === 'keyboard-pad' ||
    item.archetype === 'speakers' ||
    item.archetype === 'desk-lamp' ||
    item.archetype === 'book-stack' ||
    item.archetype === 'book-row' ||
    item.archetype === 'mug-cup' ||
    item.archetype === 'mini-plant' ||
    item.archetype === 'microwave' ||
    item.archetype === 'coffee-machine' ||
    item.archetype === 'toaster'
  );
}

export function isSurfaceFurniture(item: Pick<PlacedItem, 'archetype'>): boolean {
  return (
    isDeskOrTable(item) ||
    item.archetype === 'tv-stand' ||
    item.archetype === 'drawer' ||
    item.archetype === 'bookshelf' ||
    item.archetype === 'wall-shelf' ||
    item.archetype === 'kitchen-cabinet' ||
    item.archetype === 'kitchen-sink' ||
    item.archetype === 'kitchen-stove' ||
    item.archetype === 'mini-fridge' ||
    item.archetype === 'fridge' ||
    item.archetype === 'washer'
  );
}

/** Check if point (wx, wz) lies inside an oriented item's 2D footprint (with margin). */
export function isPointOverItem(wx: number, wz: number, target: PlacedItem, marginCm = 4): boolean {
  const dx = wx - target.x;
  const dz = wz - target.z;
  const rad = -degToRad(target.rotation);
  const lx = dx * Math.cos(rad) - dz * Math.sin(rad);
  const lz = dx * Math.sin(rad) + dz * Math.cos(rad);
  return (
    Math.abs(lx) <= target.width / 2 + marginCm &&
    Math.abs(lz) <= target.depth / 2 + marginCm
  );
}

/**
 * Automatically determines the elevation (Y in cm) for a stackable prop
 * when positioned at (x, z) over any desk, table, shelf, counter, bookshelf, or mini-fridge.
 */
export function computeAutoSurfaceElevation(
  prop: PlacedItem,
  x: number,
  z: number,
  allItems: PlacedItem[]
): number {
  let bestElevation = 0;
  let foundSurface = false;

  for (const candidate of allItems) {
    if (candidate.id === prop.id) continue;
    if (!isSurfaceFurniture(candidate)) continue;
    if (!isPointOverItem(x, z, candidate, 2)) continue;

    if (candidate.archetype === 'bookshelf') {
      // Bookshelves have 5 internal shelves (at 0.2, 0.4, 0.6, 0.8 of height)
      const shelfLevels = [0.21, 0.41, 0.61, 0.81].map((r) =>
        Math.round(candidate.elevation + candidate.height * r)
      );
      // Keep user's current shelf if already close to one, otherwise pick cozy middle shelf (0.61)
      const closest = shelfLevels.find((lvl) => Math.abs(prop.elevation - lvl) <= 12);
      const targetY = closest ?? shelfLevels[2];
      if (!foundSurface || targetY > bestElevation) {
        bestElevation = targetY;
        foundSurface = true;
      }
    } else {
      const topY = Math.round(candidate.elevation + candidate.height);
      if (!foundSurface || topY > bestElevation) {
        bestElevation = topY;
        foundSurface = true;
      }
    }
  }

  return foundSurface ? bestElevation : 0;
}

/** Finds the closest desk or table that a chair can tuck into (within 130cm of desk edge). */
export function findNearestDeskForChair(
  chair: PlacedItem,
  allItems: PlacedItem[]
): PlacedItem | null {
  if (!isTuckableChair(chair)) return null;

  // Prefer the desk it is already paired with if still nearby
  if (chair.tuckedDeskId) {
    const paired = allItems.find((i) => i.id === chair.tuckedDeskId && isDeskOrTable(i));
    if (paired) {
      const dist = Math.hypot(chair.x - paired.x, chair.z - paired.z);
      if (dist <= Math.max(paired.width, paired.depth) + 140) {
        return paired;
      }
    }
  }

  let best: PlacedItem | null = null;
  let bestEdgeDist = Infinity;

  for (const item of allItems) {
    if (item.id === chair.id || !isDeskOrTable(item)) continue;
    const dx = chair.x - item.x;
    const dz = chair.z - item.z;
    const rad = -degToRad(item.rotation);
    const lx = dx * Math.cos(rad) - dz * Math.sin(rad);
    const lz = dx * Math.sin(rad) + dz * Math.cos(rad);

    const overX = Math.max(0, Math.abs(lx) - item.width / 2);
    const overZ = Math.max(0, Math.abs(lz) - item.depth / 2);
    const edgeDist = Math.hypot(overX, overZ);

    if (edgeDist <= 120 && edgeDist < bestEdgeDist) {
      bestEdgeDist = edgeDist;
      best = item;
    }
  }

  return best;
}

/**
 * Computes the exact (x, z, rotation) for tucking a chair neatly under a desk
 * or pulling it back out to sitting position in front of the desk.
 */
export function computeChairTuckPose(
  chair: PlacedItem,
  desk: PlacedItem,
  tuckIn: boolean
): { x: number; z: number; rotation: number } {
  const dx = chair.x - desk.x;
  const dz = chair.z - desk.z;
  const deskRad = degToRad(desk.rotation);
  const invRad = -deskRad;

  // Chair center in desk-local coordinates
  const lx = dx * Math.cos(invRad) - dz * Math.sin(invRad);
  const lz = dx * Math.sin(invRad) + dz * Math.cos(invRad);

  const hw = desk.width / 2;
  const hd = desk.depth / 2;

  // Determine which of the 4 desk edges the chair belongs to
  // For standard rectangular desks, prioritize front (+Z) and back (-Z) edges unless clearly at left/right end
  const normX = Math.abs(lx) / Math.max(1, hw);
  const normZ = Math.abs(lz) / Math.max(1, hd);

  let targetLx = lx;
  let targetLz = lz;
  let localRot = 180; // default: on +Z side facing -Z (toward desk)

  const tuckDistZ = Math.max(0, hd - chair.depth * 0.36);
  const pullDistZ = hd + chair.depth * 0.5 + 10;
  const tuckDistX = Math.max(0, hw - chair.depth * 0.36);
  const pullDistX = hw + chair.depth * 0.5 + 10;

  if (desk.archetype === 'desk-round') {
    // Radial tuck/pull around round table!
    const angle = Math.atan2(lz, lx);
    const r = desk.width / 2;
    const dist = tuckIn ? Math.max(8, r - chair.depth * 0.32) : r + chair.depth * 0.5 + 10;
    targetLx = Math.cos(angle) * dist;
    targetLz = Math.sin(angle) * dist;
    // Face center of round table: knees (+Z local at 0°) should point along (-cos(angle), -sin(angle))
    const worldAngleToCenter = Math.atan2(- (chair.z - desk.z), - (chair.x - desk.x));
    const rotDeg = ((worldAngleToCenter * 180) / Math.PI - 90 + 360) % 360;
    return {
      x: Math.round(desk.x + targetLx * Math.cos(deskRad) - targetLz * Math.sin(deskRad)),
      z: Math.round(desk.z + targetLx * Math.sin(deskRad) + targetLz * Math.cos(deskRad)),
      rotation: Math.round(rotDeg),
    };
  }

  if (normX > normZ * 1.25 && (desk.archetype === 'desk-meeting' || desk.width <= 150)) {
    // East (+X) or West (-X) side of table
    const maxSlideZ = Math.max(0, hd - chair.width * 0.4);
    targetLz = Math.max(-maxSlideZ, Math.min(maxSlideZ, lz));
    if (lx >= 0) {
      targetLx = tuckIn ? tuckDistX : pullDistX;
      localRot = 90; // knees face -X
    } else {
      targetLx = -(tuckIn ? tuckDistX : pullDistX);
      localRot = 270; // knees face +X
    }
  } else {
    // South/Front (+Z) or North/Back (-Z) side of desk
    const maxSlideX = Math.max(0, hw - chair.width * 0.42);
    targetLx = Math.max(-maxSlideX, Math.min(maxSlideX, lx));
    if (lz >= 0) {
      targetLz = tuckIn ? tuckDistZ : pullDistZ;
      localRot = 180; // knees face -Z
    } else {
      targetLz = -(tuckIn ? tuckDistZ : pullDistZ);
      localRot = 0; // knees face +Z
    }
  }

  const worldX = desk.x + targetLx * Math.cos(deskRad) - targetLz * Math.sin(deskRad);
  const worldZ = desk.z + targetLx * Math.sin(deskRad) + targetLz * Math.cos(deskRad);
  const worldRot = ((desk.rotation + localRot) % 360 + 360) % 360;

  return {
    x: Math.round(worldX),
    z: Math.round(worldZ),
    rotation: Math.round(worldRot),
  };
}
