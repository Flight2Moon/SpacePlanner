import { EnvironmentConfig, PlacedItem, RoomConfig, WallOpening, WallSide } from '../types/space';
import { degToRad, Point2D } from './geometry';

export function getCompassLabel(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  const dirs = ['북향(N)', '북동향(NE)', '동향(E)', '남동향(SE)', '남향(S)', '남서향(SW)', '서향(W)', '북서향(NW)'];
  return dirs[Math.round(norm / 45) % 8];
}

export function getWindDirLabel(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  const dirs = ['북풍', '북동풍', '동풍', '남동풍', '남풍', '남서풍', '서풍', '북서풍'];
  return dirs[Math.round(norm / 45) % 8];
}

export function formatHour(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isLightFixture(item: PlacedItem): boolean {
  return (
    item.archetype === 'floor-lamp' ||
    item.archetype === 'ceiling-light' ||
    item.archetype === 'pendant-light' ||
    item.archetype === 'spotlight' ||
    item.archetype === 'desk-lamp' ||
    item.archetype === 'neon-sign'
  );
}

/** Converts a real-world compass azimuth (0=N, 90=E, 180=S, 270=W) into room XZ unit vector
 *  where room north wall (z=0) faces `facingDeg`. */
export function compassToRoomVec(compassDeg: number, facingDeg: number): Point2D {
  const rel = degToRad(compassDeg - facingDeg);
  return {
    x: Math.sin(rel),
    z: -Math.cos(rel),
  };
}

function getWallOutwardNormal(wall: WallSide): Point2D {
  if (wall === 'north') return { x: 0, z: -1 };
  if (wall === 'south') return { x: 0, z: 1 };
  if (wall === 'west') return { x: -1, z: 0 };
  return { x: 1, z: 0 };
}

function getOpeningEndpoints(op: WallOpening, room: RoomConfig): [Point2D, Point2D] {
  const hw = op.width / 2;
  if (op.wall === 'north') return [{ x: op.offset - hw, z: 0 }, { x: op.offset + hw, z: 0 }];
  if (op.wall === 'south') return [{ x: op.offset - hw, z: room.depth }, { x: op.offset + hw, z: room.depth }];
  if (op.wall === 'west') return [{ x: 0, z: op.offset - hw }, { x: 0, z: op.offset + hw }];
  return [{ x: room.width, z: op.offset - hw }, { x: room.width, z: op.offset + hw }];
}

export interface SunPatch2D {
  openingId: string;
  polygon: Point2D[];
}

export interface SunSimulationResult {
  altitudeDeg: number;
  azimuthDeg: number;
  /** Unit vector pointing FROM room TOWARD sun in 3D room coordinates */
  sunDir3D: { x: number; y: number; z: number };
  /** Horizontal unit vector of sunlight traveling INTO the room */
  rayDir2D: Point2D;
  intensity: number;
  colorHex: string;
  sunPatches: SunPatch2D[];
}

export function computeSunSimulation(
  room: RoomConfig,
  openings: WallOpening[],
  env: EnvironmentConfig
): SunSimulationResult {
  // Solar day 6:00 .. 19:00, solar noon ~ 12:30
  const t = Math.max(0, Math.min(1, (env.timeOfDay - 6) / 13));
  const sinArc = Math.sin(t * Math.PI);

  const maxAlt =
    env.season === 'summer' ? 74 : env.season === 'winter' ? 30 : 52;
  const altitudeDeg = Math.max(4, sinArc * maxAlt);

  // Azimuth sweeps East (~80°) -> South (180°) -> West (~280°)
  const azSpan = env.season === 'summer' ? 115 : env.season === 'winter' ? 75 : 95;
  const azimuthDeg = 180 - azSpan + t * azSpan * 2;

  const altRad = degToRad(altitudeDeg);
  const horizToSun = compassToRoomVec(azimuthDeg, env.facingDeg);
  const cosAlt = Math.cos(altRad);

  const sunDir3D = {
    x: horizToSun.x * cosAlt,
    y: Math.sin(altRad),
    z: horizToSun.z * cosAlt,
  };

  // Ray travels opposite to horizToSun
  const rayDir2D: Point2D = { x: -horizToSun.x, z: -horizToSun.z };

  // Warmth & intensity by solar altitude
  const intensity = Math.max(0.12, Math.min(1, sinArc * 1.15));
  const colorHex =
    altitudeDeg < 18 ? '#fb923c' : altitudeDeg < 32 ? '#fde047' : '#fef9c3';

  // Project sunlight patches through sun-facing windows & open doors
  const sunPatches: SunPatch2D[] = [];
  const tanAlt = Math.max(0.18, Math.tan(altRad));

  for (const op of openings) {
    const canPassLight = op.type === 'window' || op.openRatio > 0.15;
    if (!canPassLight) continue;

    const normal = getWallOutwardNormal(op.wall);
    const dot = normal.x * horizToSun.x + normal.z * horizToSun.z;
    if (dot <= 0.08) continue; // Wall faces away from sun

    const [p1, p2] = getOpeningEndpoints(op, room);
    const nearDist = Math.min(room.width + room.depth, op.sillHeight / tanAlt);
    const farDist = Math.min(
      Math.max(room.width, room.depth) * 1.15,
      (op.sillHeight + op.height) / tanAlt
    );

    const clampPt = (pt: Point2D): Point2D => ({
      x: Math.max(0, Math.min(room.width, pt.x)),
      z: Math.max(0, Math.min(room.depth, pt.z)),
    });

    const q1 = clampPt({ x: p1.x + rayDir2D.x * nearDist, z: p1.z + rayDir2D.z * nearDist });
    const q2 = clampPt({ x: p2.x + rayDir2D.x * nearDist, z: p2.z + rayDir2D.z * nearDist });
    const q3 = clampPt({ x: p2.x + rayDir2D.x * farDist, z: p2.z + rayDir2D.z * farDist });
    const q4 = clampPt({ x: p1.x + rayDir2D.x * farDist, z: p1.z + rayDir2D.z * farDist });

    sunPatches.push({
      openingId: op.id,
      polygon: [q1, q2, q3, q4],
    });
  }

  return {
    altitudeDeg,
    azimuthDeg,
    sunDir3D,
    rayDir2D,
    intensity,
    colorHex,
    sunPatches,
  };
}

export interface WindOpeningPort {
  openingId: string;
  role: 'inlet' | 'outlet';
  center: Point2D;
  inwardNormal: Point2D;
  width: number;
}

export interface WindStreamline {
  points: Point2D[];
  isCrossFlow: boolean;
}

export interface WindSimulationResult {
  ports: WindOpeningPort[];
  streamlines: WindStreamline[];
  status: 'cross' | 'single' | 'blocked';
  statusLabel: string;
}

/**
 * Computes indoor airflow ports (inlets & outlets) and curved streamlines
 * that deflect around tall furniture obstacles (height >= 65cm).
 */
export function computeWindSimulation(
  room: RoomConfig,
  items: PlacedItem[],
  openings: WallOpening[],
  env: EnvironmentConfig
): WindSimulationResult {
  // Vector pointing TOWARD where wind comes from
  const windFromVec = compassToRoomVec(env.windFromDeg, env.facingDeg);
  // Air moves in opposite direction
  const windTravelVec: Point2D = { x: -windFromVec.x, z: -windFromVec.z };

  const ports: WindOpeningPort[] = [];
  for (const op of openings) {
    // Windows are assumed openable for ventilation; doors pass wind when openRatio > 0.1
    const openForAir = op.type === 'window' || op.openRatio > 0.1;
    if (!openForAir) continue;

    const [p1, p2] = getOpeningEndpoints(op, room);
    const center: Point2D = { x: (p1.x + p2.x) / 2, z: (p1.z + p2.z) / 2 };
    const outNormal = getWallOutwardNormal(op.wall);
    const inwardNormal: Point2D = { x: -outNormal.x, z: -outNormal.z };
    const dot = outNormal.x * windFromVec.x + outNormal.z * windFromVec.z;

    ports.push({
      openingId: op.id,
      role: dot > 0.12 ? 'inlet' : 'outlet',
      center,
      inwardNormal,
      width: op.width,
    });
  }

  const inlets = ports.filter((p) => p.role === 'inlet');
  const outlets = ports.filter((p) => p.role === 'outlet');

  if (ports.length === 0) {
    return {
      ports,
      streamlines: [],
      status: 'blocked',
      statusLabel: '열린 문·창문 없음 (환기 불가)',
    };
  }

  // Tall furniture acts as airflow obstacle (deflects streamlines)
  const obstacles = items
    .filter((i) => i.height >= 65 && !isLightFixture(i))
    .map((i) => ({
      x: i.x,
      z: i.z,
      radius: Math.max(i.width, i.depth) * 0.55 + 12,
    }));

  const streamlines: WindStreamline[] = [];
  const activeInlets = inlets.length > 0 ? inlets : [ports[0]];
  const isCross = inlets.length > 0 && outlets.length > 0;

  const traceLine = (start: Point2D, targetOutlet: WindOpeningPort | null, initialDir: Point2D): Point2D[] => {
    const pts: Point2D[] = [{ ...start }];
    let cx = start.x;
    let cz = start.z;
    const stepSize = 18; // cm
    const maxSteps = Math.round((room.width + room.depth) / stepSize) + 8;

    for (let s = 0; s < maxSteps; s++) {
      let vx = windTravelVec.x * 0.55 + initialDir.x * 0.25;
      let vz = windTravelVec.z * 0.55 + initialDir.z * 0.25;

      // Pull smoothly toward outlet if cross-ventilation exists
      if (targetOutlet) {
        const dx = targetOutlet.center.x - cx;
        const dz = targetOutlet.center.z - cz;
        const dist = Math.hypot(dx, dz);
        if (dist < 24) {
          pts.push({ ...targetOutlet.center });
          break;
        }
        const pull = Math.min(1.4, 0.65 + (1 - Math.min(1, dist / 400)) * 0.9);
        vx += (dx / dist) * pull;
        vz += (dz / dist) * pull;
      }

      // Deflect around furniture obstacles
      for (const obs of obstacles) {
        const dx = cx - obs.x;
        const dz = cz - obs.z;
        const dist = Math.hypot(dx, dz);
        if (dist < obs.radius * 1.45 && dist > 1) {
          const strength = ((obs.radius * 1.45 - dist) / (obs.radius * 1.45)) * 2.2;
          vx += (dx / dist) * strength;
          vz += (dz / dist) * strength;
        }
      }

      const len = Math.hypot(vx, vz);
      if (len < 1e-4) break;
      cx += (vx / len) * stepSize;
      cz += (vz / len) * stepSize;

      // Stop at room boundary
      if (cx < 4 || cx > room.width - 4 || cz < 4 || cz > room.depth - 4) {
        pts.push({
          x: Math.max(0, Math.min(room.width, cx)),
          z: Math.max(0, Math.min(room.depth, cz)),
        });
        break;
      }
      pts.push({ x: cx, z: cz });
    }
    return pts;
  };

  for (const inlet of activeInlets) {
    const tangent: Point2D = { x: -inlet.inwardNormal.z, z: inlet.inwardNormal.x };
    const offsets = [-0.32, 0, 0.32];
    const target =
      outlets.length > 0
        ? outlets[0]
        : null;

    for (let i = 0; i < offsets.length; i++) {
      const shift = offsets[i] * inlet.width;
      const start: Point2D = {
        x: Math.max(6, Math.min(room.width - 6, inlet.center.x + tangent.x * shift + inlet.inwardNormal.x * 10)),
        z: Math.max(6, Math.min(room.depth - 6, inlet.center.z + tangent.z * shift + inlet.inwardNormal.z * 10)),
      };
      const outPick = outlets.length > 0 ? outlets[i % outlets.length] : target;
      const pts = traceLine(start, outPick, inlet.inwardNormal);
      if (pts.length >= 2) {
        streamlines.push({ points: pts, isCrossFlow: isCross });
      }
    }
  }

  return {
    ports,
    streamlines,
    status: isCross ? 'cross' : 'single',
    statusLabel: isCross
      ? `맞통풍 원활 (유입 ${inlets.length} · 배출 ${outlets.length})`
      : '단면 환기 (반대편 문·창문을 열면 맞통풍 형성)',
  };
}
