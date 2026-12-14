import { FURNITURE_CATALOG } from '../data/catalog';
import {
  DoorType,
  EnvironmentConfig,
  HingeSide,
  InventoryItem,
  ItemCategory,
  LeftoverDisposition,
  MeshArchetype,
  PlacedItem,
  Point2D,
  RoomConfig,
  SeasonType,
  SpaceStateData,
  SwingDirection,
  WallOpening,
  WallSide,
} from '../types/space';
import { clampOpeningOffset } from './geometry';
import { tryUnpackCompactPayload } from './shareLink';

export const DEFAULT_ENV_CONFIG: EnvironmentConfig = {
  facingDeg: 180,
  sunEnabled: false,
  timeOfDay: 11.5,
  season: 'spring',
  lightingEnabled: false,
  nightMode: false,
  windEnabled: false,
  windFromDeg: 180,
  windSpeed: 4,
};

const VALID_CATEGORIES = new Set<ItemCategory>([
  'decor',
  'desks',
  'chairs',
  'living',
  'storage',
  'appliances',
  'kitchen',
  'bathroom',
  'exhibition',
]);

const VALID_ARCHETYPES = new Set<MeshArchetype>([
  'desk-standard',
  'desk-lshape',
  'desk-standing',
  'desk-meeting',
  'desk-round',
  'desk-bar',
  'desk-reception',
  'desk-gaming',
  'desk-folding',
  'chair-office',
  'chair-gaming',
  'chair-dining',
  'chair-stool',
  'chair-armchair',
  'chair-bench',
  'sofa-2',
  'sofa-3',
  'sofa-lshape',
  'bed',
  'bookshelf',
  'wardrobe',
  'drawer',
  'tv-stand',
  'partition',
  'tv',
  'fridge',
  'fridge-double',
  'washer',
  'aircon-stand',
  'aircon-wall',
  'air-purifier',
  'monitor-pc',
  'printer',
  'water-purifier',
  'kitchen-sink',
  'kitchen-stove',
  'kitchen-island',
  'kitchen-cabinet',
  'toilet',
  'bathroom-sink',
  'bathtub',
  'shower-booth',
  'exhibition-booth',
  'showcase',
  'easel',
  'whiteboard',
  'projector-screen',
  'plant',
  'kiosk',
  'floor-lamp',
  'ceiling-light',
  'pendant-light',
  'spotlight',
  'pc-tower',
  'laptop',
  'keyboard-pad',
  'speakers',
  'desk-lamp',
  'book-stack',
  'book-row',
  'mug-cup',
  'mini-plant',
  'microwave',
  'coffee-machine',
  'toaster',
  'mini-fridge',
  'rug-rect',
  'rug-round',
  'beanbag',
  'wall-poster',
  'wall-shelf',
  'neon-sign',
  'standing-mirror',
  'guitar-stand',
  'cat-bed',
  'pillar',
  'custom-box',
]);

// Legacy catalog ID aliases mapped to current catalog IDs if renamed
const LEGACY_CATALOG_ALIASES: Record<string, string> = {
  'desk-standard': 'desk-office-120',
  'desk-wide': 'desk-office-160',
  'monitor': 'monitor-pc',
  'bookshelf': 'bookshelf-mid',
  'fridge': 'fridge-std',
};

function numOr(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function normalizePolygon(rawPoly: unknown): Point2D[] | undefined {
  if (!Array.isArray(rawPoly) || rawPoly.length < 3) return undefined;
  const pts: Point2D[] = [];
  for (const entry of rawPoly) {
    if (Array.isArray(entry) && entry.length >= 2) {
      const x = Number(entry[0]);
      const z = Number(entry[1]);
      if (Number.isFinite(x) && Number.isFinite(z)) pts.push({ x, z });
    } else if (isRecord(entry)) {
      const x = Number(entry.x);
      const z = Number(entry.z ?? entry.y);
      if (Number.isFinite(x) && Number.isFinite(z)) pts.push({ x, z });
    }
  }
  return pts.length >= 3 ? pts : undefined;
}

function normalizeRoom(rawRoom: Record<string, unknown>): RoomConfig {
  const polygon = normalizePolygon(rawRoom.polygon);
  let width = clamp(numOr(rawRoom.width ?? rawRoom.w, 420), 100, 3000);
  let depth = clamp(numOr(rawRoom.depth ?? rawRoom.d ?? rawRoom.length, 340), 100, 3000);

  if (polygon) {
    const maxX = Math.max(...polygon.map((p) => p.x));
    const maxZ = Math.max(...polygon.map((p) => p.z));
    width = Math.max(width, Math.round(maxX));
    depth = Math.max(depth, Math.round(maxZ));
  }

  return {
    name: typeof rawRoom.name === 'string' && rawRoom.name.trim() ? rawRoom.name.trim() : '불러온 공간',
    width,
    depth,
    height: clamp(numOr(rawRoom.height ?? rawRoom.ceilingHeight ?? rawRoom.h, 260), 180, 800),
    wallThickness: clamp(numOr(rawRoom.wallThickness ?? rawRoom.thickness, 15), 5, 50),
    floorColor:
      typeof rawRoom.floorColor === 'string' && rawRoom.floorColor.startsWith('#')
        ? rawRoom.floorColor
        : '#eadbc8',
    wallColor:
      typeof rawRoom.wallColor === 'string' && rawRoom.wallColor.startsWith('#')
        ? rawRoom.wallColor
        : '#fff9f2',
    polygon,
  };
}

function normalizePlacedItem(raw: Record<string, unknown>, idx: number, room: RoomConfig): PlacedItem {
  const rawCatId = typeof raw.catalogId === 'string' ? raw.catalogId : '';
  const resolvedCatId = LEGACY_CATALOG_ALIASES[rawCatId] || rawCatId;
  const catalogMatch =
    FURNITURE_CATALOG.find((c) => c.id === resolvedCatId) ||
    (typeof raw.archetype === 'string'
      ? FURNITURE_CATALOG.find((c) => c.archetype === raw.archetype)
      : undefined);

  const rawArch = typeof raw.archetype === 'string' ? (raw.archetype as MeshArchetype) : undefined;
  const archetype: MeshArchetype =
    rawArch && VALID_ARCHETYPES.has(rawArch)
      ? rawArch
      : catalogMatch?.archetype ?? 'custom-box';

  const rawCat = typeof raw.category === 'string' ? (raw.category as ItemCategory) : undefined;
  const category: ItemCategory =
    rawCat && VALID_CATEGORIES.has(rawCat)
      ? rawCat
      : catalogMatch?.category ?? 'storage';

  const width = clamp(numOr(raw.width ?? raw.w, catalogMatch?.width ?? 80), 8, 1500);
  const depth = clamp(numOr(raw.depth ?? raw.d, catalogMatch?.depth ?? 60), 4, 1500);
  const height = clamp(numOr(raw.height ?? raw.h, catalogMatch?.height ?? 75), 1, 600);

  // Support legacy 2D-only JSONs where `y` might have been used for Z or elevation
  const hasZ = raw.z !== undefined;
  const x = numOr(raw.x, Math.round(room.width / 2));
  const z = hasZ ? numOr(raw.z, Math.round(room.depth / 2)) : numOr(raw.y, Math.round(room.depth / 2));
  const elevation = clamp(
    numOr(raw.elevation ?? (hasZ ? raw.y : undefined), catalogMatch?.elevation ?? 0),
    0,
    400
  );

  const rotRaw = numOr(raw.rotation ?? raw.angle ?? raw.rot, 0);
  const rotation = ((rotRaw % 360) + 360) % 360;

  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id
        : `legacy-item-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    catalogId: catalogMatch?.id || resolvedCatId || 'custom-box',
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : catalogMatch?.name ?? `가구 ${idx + 1}`,
    category,
    archetype,
    x,
    z,
    elevation,
    width,
    depth,
    height,
    rotation,
    color:
      typeof raw.color === 'string' && raw.color.trim()
        ? raw.color
        : catalogMatch?.color ?? '#f3d5b5',
    accentColor:
      typeof raw.accentColor === 'string' && raw.accentColor.trim()
        ? raw.accentColor
        : catalogMatch?.accentColor,
    locked: Boolean(raw.locked),
    tuckedIn: Boolean(raw.tuckedIn),
    tuckedDeskId: typeof raw.tuckedDeskId === 'string' ? raw.tuckedDeskId : undefined,
  };
}

function normalizeOpening(raw: Record<string, unknown>, idx: number, room: RoomConfig): WallOpening {
  const validTypes = new Set<DoorType>(['single', 'double', 'sliding', 'folding', 'window']);
  const validWalls = new Set<WallSide>(['north', 'south', 'east', 'west']);

  const type: DoorType =
    typeof raw.type === 'string' && validTypes.has(raw.type as DoorType)
      ? (raw.type as DoorType)
      : 'single';
  const isWin = type === 'window';

  const wall: WallSide =
    typeof raw.wall === 'string' && validWalls.has(raw.wall as WallSide)
      ? (raw.wall as WallSide)
      : 'south';

  const wallLen = wall === 'north' || wall === 'south' ? room.width : room.depth;
  const width = clamp(numOr(raw.width ?? raw.w, isWin ? 150 : 90), 40, 500);
  const height = clamp(numOr(raw.height ?? raw.h, isWin ? 130 : 210), 40, Math.max(60, room.height - 10));
  const sillHeight = clamp(numOr(raw.sillHeight ?? raw.sill, isWin ? 90 : 0), 0, 240);

  let openRatio = 0.75;
  if (isWin) {
    openRatio = 0;
  } else if (raw.openRatio !== undefined) {
    openRatio = clamp(numOr(raw.openRatio, 0.75), 0, 1);
  } else if (typeof raw.isOpen === 'boolean') {
    openRatio = raw.isOpen ? 0.85 : 0;
  }

  const opening: WallOpening = {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id
        : `legacy-op-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : isWin
        ? '창문'
        : '문',
    type,
    wall,
    offset: numOr(raw.offset ?? raw.position, Math.round(wallLen / 2)),
    width,
    height,
    sillHeight,
    swingDirection: raw.swingDirection === 'outward' ? 'outward' : ('inward' as SwingDirection),
    hingeSide: raw.hingeSide === 'right' ? 'right' : ('left' as HingeSide),
    maxOpenAngle: clamp(numOr(raw.maxOpenAngle ?? raw.openAngle, isWin ? 0 : 90), 0, 180),
    openRatio,
    color:
      typeof raw.color === 'string' && raw.color.trim()
        ? raw.color
        : isWin
        ? '#bae6fd'
        : '#d4a373',
  };

  opening.offset = clampOpeningOffset(opening, room);
  return opening;
}

function normalizeEnvironment(rawEnv: unknown): EnvironmentConfig {
  if (!isRecord(rawEnv)) return { ...DEFAULT_ENV_CONFIG };
  const validSeasons = new Set<SeasonType>(['spring', 'summer', 'autumn', 'winter']);
  const season: SeasonType =
    typeof rawEnv.season === 'string' && validSeasons.has(rawEnv.season as SeasonType)
      ? (rawEnv.season as SeasonType)
      : DEFAULT_ENV_CONFIG.season;

  return {
    facingDeg: ((numOr(rawEnv.facingDeg ?? rawEnv.compassDeg, DEFAULT_ENV_CONFIG.facingDeg) % 360) + 360) % 360,
    sunEnabled: Boolean(rawEnv.sunEnabled),
    timeOfDay: clamp(numOr(rawEnv.timeOfDay, DEFAULT_ENV_CONFIG.timeOfDay), 6, 19.5),
    season,
    lightingEnabled: Boolean(rawEnv.lightingEnabled),
    nightMode: Boolean(rawEnv.nightMode),
    windEnabled: Boolean(rawEnv.windEnabled),
    windFromDeg: ((numOr(rawEnv.windFromDeg ?? rawEnv.windDirectionDeg, DEFAULT_ENV_CONFIG.windFromDeg) % 360) + 360) % 360,
    windSpeed: clamp(numOr(rawEnv.windSpeed, DEFAULT_ENV_CONFIG.windSpeed), 1, 10),
  };
}

export interface MigrationResult {
  state: SpaceStateData;
  isLegacyMigrated: boolean;
  summary: string;
}

/**
 * Accepts ANY SpacePlanner JSON payload from v1.0 through the current version
 * and safely migrates/normalizes all fields so it can be viewed and edited seamlessly.
 */
export function migrateProjectJSON(rawInput: unknown): MigrationResult | null {
  if (!isRecord(rawInput)) return null;

  // Support compact snapshot payload format `{ v: 1, r: [...], i: [...] }` if imported as JSON
  const unpackedCompact = tryUnpackCompactPayload(rawInput);
  if (unpackedCompact) {
    return {
      state: unpackedCompact,
      isLegacyMigrated: false,
      summary: `프로젝트 불러오기 완료 (${unpackedCompact.room.name} · 가구 ${unpackedCompact.items.length}개)`,
    };
  }

  // Unwrap `{ state: { ... } }` or `{ data: { ... } }` wrappers if present
  const root: Record<string, unknown> = isRecord(rawInput.state)
    ? rawInput.state
    : isRecord(rawInput.data)
    ? rawInput.data
    : rawInput;

  // Accept `room` object, or even top-level `{ width, depth, items }` from very early prototypes
  const rawRoom = isRecord(root.room)
    ? root.room
    : typeof root.width === 'number' && typeof root.depth === 'number'
    ? root
    : null;

  if (!rawRoom) return null;

  const rawItems = Array.isArray(root.items)
    ? root.items
    : Array.isArray(root.furniture)
    ? root.furniture
    : Array.isArray(root.placedItems)
    ? root.placedItems
    : null;

  if (!rawItems) return null;

  const rawOpenings = Array.isArray(root.openings)
    ? root.openings
    : Array.isArray(root.doors)
    ? root.doors
    : [];

  const rawInventory = Array.isArray(root.inventory)
    ? root.inventory
    : Array.isArray(root.leftovers)
    ? root.leftovers
    : [];

  const isLegacy =
    root.environment === undefined ||
    root.inventory === undefined ||
    root.updatedAt === undefined;

  const room = normalizeRoom(rawRoom);

  const usedIds = new Set<string>();
  const ensureUniqueId = (id: string, prefix: string): string => {
    let candidate = id;
    while (usedIds.has(candidate)) {
      candidate = `${prefix}-${Math.random().toString(36).slice(2, 7)}`;
    }
    usedIds.add(candidate);
    return candidate;
  };

  const items: PlacedItem[] = rawItems
    .filter(isRecord)
    .map((it, idx) => {
      const norm = normalizePlacedItem(it, idx, room);
      norm.id = ensureUniqueId(norm.id, 'item');
      return norm;
    });

  // Sort rugs first so legacy imports also layer rugs cleanly under furniture
  items.sort((a, b) => {
    const aRug = a.archetype === 'rug-rect' || a.archetype === 'rug-round' ? 0 : 1;
    const bRug = b.archetype === 'rug-rect' || b.archetype === 'rug-round' ? 0 : 1;
    return aRug - bRug;
  });

  const openings: WallOpening[] = rawOpenings
    .filter(isRecord)
    .map((op, idx) => {
      const norm = normalizeOpening(op, idx, room);
      norm.id = ensureUniqueId(norm.id, 'op');
      return norm;
    });

  const validDispositions = new Set<LeftoverDisposition>(['dispose', 'store', 'relocate', 'other']);
  const inventory: InventoryItem[] = rawInventory
    .filter(isRecord)
    .map((inv, idx) => {
      const base = normalizePlacedItem(inv, idx + 1000, room);
      base.id = ensureUniqueId(base.id, 'inv');
      const disp: LeftoverDisposition =
        typeof inv.disposition === 'string' && validDispositions.has(inv.disposition as LeftoverDisposition)
          ? (inv.disposition as LeftoverDisposition)
          : 'store';
      return {
        ...base,
        disposition: disp,
        dispositionNote: typeof inv.dispositionNote === 'string' ? inv.dispositionNote : '',
      };
    });

  const environment = normalizeEnvironment(root.environment);

  const state: SpaceStateData = {
    room,
    items,
    openings,
    inventory,
    rearrangeMode: Boolean(root.rearrangeMode),
    environment,
    updatedAt: typeof root.updatedAt === 'number' ? root.updatedAt : Date.now(),
    sessionCode: typeof root.sessionCode === 'string' ? root.sessionCode : undefined,
  };

  return {
    state,
    isLegacyMigrated: isLegacy,
    summary: isLegacy
      ? `이전 버전 JSON 자동 변환 완료 (${room.name} · 가구 ${items.length}개)`
      : `프로젝트 불러오기 완료 (${room.name} · 가구 ${items.length}개)`,
  };
}
