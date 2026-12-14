import { create } from 'zustand';
import { FURNITURE_CATALOG, ROOM_PRESETS } from '../data/catalog';
import {
  CatalogItem,
  DoorType,
  EnvironmentConfig,
  InventoryItem,
  LeftoverDisposition,
  MeshArchetype,
  PlacedItem,
  Point2D,
  RoomConfig,
  SpaceStateData,
  UnitType,
  ViewMode,
  WallOpening,
  WallSide,
} from '../types/space';

export const DEFAULT_ENVIRONMENT: EnvironmentConfig = {
  facingDeg: 180, // 도면 상단(북쪽 벽)이 정남향
  sunEnabled: false,
  timeOfDay: 11.5,
  season: 'spring',
  lightingEnabled: false,
  nightMode: false,
  windEnabled: false,
  windFromDeg: 180,
  windSpeed: 4,
};
import {
  buildFloorShapePreset,
  clampOpeningOffset,
  computeAutoSurfaceElevation,
  computeChairTuckPose,
  degToRad,
  findNearestDeskForChair,
  FloorShapePreset,
  isDeskOrTable,
  isPointOverItem,
  isStackableProp,
  isSurfaceFurniture,
  isTuckableChair,
} from '../utils/geometry';
import { migrateProjectJSON, MigrationResult } from '../utils/projectMigration';

const STORAGE_KEY = 'spaceplanner_state_v1';

function generateId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function cloneState(data: SpaceStateData): SpaceStateData {
  return JSON.parse(JSON.stringify(data));
}

function getShortBaseName(archetype: MeshArchetype, fallback: string): string {
  if (archetype.startsWith('desk-')) return '책상';
  if (archetype.startsWith('chair-')) return '의자';
  if (archetype.startsWith('sofa-')) return '소파';
  if (archetype === 'bed') return '침대';
  if (archetype === 'bookshelf') return '책장';
  if (archetype === 'wardrobe') return '옷장';
  if (archetype === 'drawer') return '서랍장';
  if (archetype === 'tv-stand') return '거실장';
  if (archetype === 'tv') return 'TV';
  if (archetype === 'fridge' || archetype === 'fridge-double') return '냉장고';
  if (archetype === 'washer') return '세탁기';
  if (archetype === 'aircon-stand' || archetype === 'aircon-wall') return '에어컨';
  if (archetype === 'air-purifier') return '공기청정기';
  if (archetype === 'monitor-pc') return '모니터';
  if (archetype === 'printer') return '복합기';
  if (archetype === 'water-purifier') return '정수기';
  if (archetype === 'kitchen-sink') return '싱크대';
  if (archetype === 'kitchen-stove') return '조리대';
  if (archetype === 'kitchen-island') return '아일랜드';
  if (archetype === 'toilet') return '양변기';
  if (archetype === 'bathroom-sink') return '세면대';
  if (archetype === 'bathtub') return '욕조';
  if (archetype === 'shower-booth') return '샤워부스';
  if (archetype === 'exhibition-booth') return '전시부스';
  if (archetype === 'showcase') return '쇼케이스';
  if (archetype === 'whiteboard') return '화이트보드';
  if (archetype === 'plant') return '화분';
  if (archetype === 'kiosk') return '키오스크';
  if (archetype === 'partition') return '파티션';
  if (archetype === 'floor-lamp') return '스탠드 조명';
  if (archetype === 'ceiling-light') return '천장 조명';
  if (archetype === 'pendant-light') return '펜던트 조명';
  if (archetype === 'spotlight') return '스포트라이트';
  if (archetype === 'pc-tower') return 'PC 본체';
  if (archetype === 'laptop') return '노트북';
  if (archetype === 'keyboard-pad') return '키보드';
  if (archetype === 'speakers') return '스피커';
  if (archetype === 'desk-lamp') return '탁상 스탠드';
  if (archetype === 'book-stack') return '책 묶음';
  if (archetype === 'book-row') return '책꽂이';
  if (archetype === 'mug-cup') return '머그컵';
  if (archetype === 'mini-plant') return '다육이';
  if (archetype === 'microwave') return '전자레인지';
  if (archetype === 'coffee-machine') return '커피머신';
  if (archetype === 'toaster') return '토스터기';
  if (archetype === 'mini-fridge') return '미니 냉장고';
  if (archetype === 'rug-rect' || archetype === 'rug-round') return '러그';
  if (archetype === 'beanbag') return '빈백';
  if (archetype === 'cat-bed') return '반려 방석';
  if (archetype === 'wall-shelf') return '벽선반';
  if (archetype === 'wall-poster') return '액자';
  if (archetype === 'neon-sign') return '네온사인';
  if (archetype === 'standing-mirror') return '전신거울';
  if (archetype === 'guitar-stand') return '기타';
  if (archetype === 'custom-box') return '커스텀 가구';
  return fallback;
}

/** Generates sequential auto-names like "책상 1", "의자 1", "의자 2" avoiding collisions. */
export function getNextAutoName(
  archetype: MeshArchetype,
  fallback: string,
  items: PlacedItem[],
  inventory: InventoryItem[]
): string {
  const base = getShortBaseName(archetype, fallback);
  const existingNames = new Set<string>([
    ...items.map((i) => i.name.trim()),
    ...inventory.map((i) => i.name.trim()),
  ]);
  let idx = 1;
  while (existingNames.has(`${base} ${idx}`)) {
    idx++;
  }
  return `${base} ${idx}`;
}

function loadInitialState(): SpaceStateData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      const migrated = migrateProjectJSON(parsed);
      if (migrated) {
        return migrated.state;
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    ...cloneState(ROOM_PRESETS[0].state),
    inventory: [],
    rearrangeMode: false,
    environment: { ...DEFAULT_ENVIRONMENT },
  };
}

function persistState(data: SpaceStateData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export type SelectionTarget =
  | { kind: 'item'; id: string }
  | { kind: 'opening'; id: string }
  | null;

interface PlannerStore {
  room: RoomConfig;
  items: PlacedItem[];
  openings: WallOpening[];
  inventory: InventoryItem[];
  rearrangeMode: boolean;
  environment: EnvironmentConfig;
  selection: SelectionTarget;
  unit: UnitType;
  viewMode: ViewMode;
  snapToGrid: boolean;
  gridSize: number; // cm
  showDoorArcs: boolean;
  showDimensions: boolean;
  wallCutaway: boolean;
  editingFloorShape: boolean;
  history: SpaceStateData[];
  historyIndex: number;
  lastChangeSource: 'local' | 'remote';
  revision: number;
  updatedAt: number;
  sessionCode?: string;

  // Actions
  setUnit: (unit: UnitType) => void;
  setViewMode: (mode: ViewMode) => void;
  toggleSnapToGrid: () => void;
  toggleDoorArcs: () => void;
  toggleDimensions: () => void;
  toggleWallCutaway: () => void;
  toggleEditingFloorShape: () => void;
  select: (target: SelectionTarget) => void;
  updateEnvironment: (partial: Partial<EnvironmentConfig>) => void;

  updateRoom: (partial: Partial<RoomConfig>, commitHistory?: boolean) => void;
  setRoomPolygon: (polygon: Point2D[] | undefined, commitHistory?: boolean) => void;
  applyFloorShapePreset: (preset: FloorShapePreset) => void;
  loadPreset: (presetId: string) => void;
  clearRoom: () => void;

  addItemFromCatalog: (
    catalogItem: CatalogItem,
    options?: { x?: number; z?: number; customName?: string }
  ) => string;
  addCustomItem: (spec: {
    name: string;
    width: number;
    depth: number;
    height: number;
    color: string;
  }) => string;
  addScannedItems: (newItems: PlacedItem[]) => void;
  updateItem: (id: string, partial: Partial<PlacedItem>, commitHistory?: boolean) => void;
  duplicateItem: (id: string) => void;
  removeItem: (id: string) => void;
  toggleChairTuck: (chairId: string) => boolean;
  tuckChairsAroundDesk: (deskId: string, tuckIn: boolean) => number;

  // Rearrange / Inventory (Clash of Clans style)
  enterRearrangeMode: () => void;
  stashItemToInventory: (id: string) => void;
  stashAllToInventory: () => void;
  placeFromInventory: (id: string, pos?: { x: number; z: number }) => void;
  updateInventoryItem: (
    id: string,
    partial: { disposition?: LeftoverDisposition; dispositionNote?: string; name?: string }
  ) => void;
  removeInventoryItem: (id: string) => void;
  finalizeRearrange: () => void;

  addOpening: (type: DoorType, wall?: WallSide) => string;
  updateOpening: (id: string, partial: Partial<WallOpening>, commitHistory?: boolean) => void;
  toggleDoorOpen: (id: string) => void;
  toggleAllDoors: (open: boolean) => void;
  removeOpening: (id: string) => void;

  commitSnapshot: () => void;
  undo: () => void;
  redo: () => void;

  applyRemoteState: (state: SpaceStateData) => void;
  importProjectJSON: (rawInput: unknown) => MigrationResult | null;
  setSessionCode: (code: string | undefined) => void;
  flushToStorage: () => void;
  exportStateData: () => SpaceStateData;
}

const initial = loadInitialState();

export const usePlannerStore = create<PlannerStore>((set, get) => {
  const pushAndSave = (nextData: SpaceStateData, source: 'local' | 'remote' = 'local') => {
    const now = source === 'remote' && nextData.updatedAt ? nextData.updatedAt : Date.now();
    const normalized: SpaceStateData = {
      room: nextData.room,
      items: nextData.items,
      openings: nextData.openings,
      inventory: nextData.inventory ?? get().inventory,
      rearrangeMode: nextData.rearrangeMode ?? get().rearrangeMode,
      environment: nextData.environment ?? get().environment,
      updatedAt: now,
      sessionCode: nextData.sessionCode ?? get().sessionCode,
    };
    persistState(normalized);
    set((s) => {
      const sliced = s.history.slice(0, s.historyIndex + 1);
      const nextHistory = [...sliced, cloneState(normalized)].slice(-40);
      return {
        room: normalized.room,
        items: normalized.items,
        openings: normalized.openings,
        inventory: normalized.inventory ?? [],
        rearrangeMode: normalized.rearrangeMode ?? false,
        history: nextHistory,
        historyIndex: nextHistory.length - 1,
        lastChangeSource: source,
        revision: s.revision + 1,
        updatedAt: now,
        sessionCode: normalized.sessionCode,
      };
    });
  };

  return {
    room: initial.room,
    items: initial.items,
    openings: initial.openings,
    inventory: initial.inventory ?? [],
    rearrangeMode: initial.rearrangeMode ?? false,
    environment: initial.environment ?? { ...DEFAULT_ENVIRONMENT },
    selection: null,
    unit: 'cm',
    viewMode: 'split',
    snapToGrid: true,
    gridSize: 5,
    showDoorArcs: true,
    showDimensions: true,
    wallCutaway: true,
    editingFloorShape: false,
    history: [cloneState(initial)],
    historyIndex: 0,
    lastChangeSource: 'local',
    revision: 0,
    updatedAt: initial.updatedAt ?? 0,
    sessionCode: initial.sessionCode,

    setUnit: (unit) => set({ unit }),
    setViewMode: (viewMode) => set({ viewMode }),
    toggleSnapToGrid: () => set((s) => ({ snapToGrid: !s.snapToGrid })),
    toggleDoorArcs: () => set((s) => ({ showDoorArcs: !s.showDoorArcs })),
    toggleDimensions: () => set((s) => ({ showDimensions: !s.showDimensions })),
    toggleWallCutaway: () => set((s) => ({ wallCutaway: !s.wallCutaway })),
    toggleEditingFloorShape: () => set((s) => ({ editingFloorShape: !s.editingFloorShape })),
    select: (selection) => set({ selection }),

    updateEnvironment: (partial) => {
      const s = get();
      const nextEnv: EnvironmentConfig = { ...s.environment, ...partial };
      const nextData: SpaceStateData = {
        room: s.room,
        items: s.items,
        openings: s.openings,
        inventory: s.inventory,
        rearrangeMode: s.rearrangeMode,
        environment: nextEnv,
      };
      persistState(nextData);
      set((prev) => ({
        environment: nextEnv,
        lastChangeSource: 'local',
        revision: prev.revision + 1,
      }));
    },

    updateRoom: (partial, commitHistory = true) => {
      const s = get();
      const nextW = Math.max(100, Math.min(3000, partial.width ?? s.room.width));
      const nextD = Math.max(100, Math.min(3000, partial.depth ?? s.room.depth));

      // Scale custom polygon proportionally when overall width/depth changes
      let nextPoly = partial.polygon !== undefined ? partial.polygon : s.room.polygon;
      if (nextPoly && nextPoly.length >= 3 && (nextW !== s.room.width || nextD !== s.room.depth)) {
        const sx = nextW / Math.max(1, s.room.width);
        const sz = nextD / Math.max(1, s.room.depth);
        nextPoly = nextPoly.map((pt) => ({
          x: Math.round(pt.x * sx),
          z: Math.round(pt.z * sz),
        }));
      }

      const nextRoom: RoomConfig = {
        ...s.room,
        ...partial,
        width: nextW,
        depth: nextD,
        height: Math.max(180, Math.min(800, partial.height ?? s.room.height)),
        wallThickness: Math.max(5, Math.min(50, partial.wallThickness ?? s.room.wallThickness)),
        polygon: nextPoly,
      };
      const nextOpenings = s.openings.map((op) => ({
        ...op,
        offset: clampOpeningOffset(op, nextRoom),
      }));
      const nextData: SpaceStateData = {
        room: nextRoom,
        items: s.items,
        openings: nextOpenings,
        inventory: s.inventory,
        rearrangeMode: s.rearrangeMode,
      };
      if (commitHistory) {
        pushAndSave(nextData);
      } else {
        persistState(nextData);
        set((prev) => ({
          room: nextRoom,
          openings: nextOpenings,
          lastChangeSource: 'local',
          revision: prev.revision + 1,
        }));
      }
    },

    setRoomPolygon: (polygon, commitHistory = false) => {
      const s = get();
      let nextW = s.room.width;
      let nextD = s.room.depth;
      if (polygon && polygon.length >= 3) {
        const maxX = Math.max(...polygon.map((p) => p.x));
        const maxZ = Math.max(...polygon.map((p) => p.z));
        nextW = Math.max(100, Math.round(maxX));
        nextD = Math.max(100, Math.round(maxZ));
      }
      const nextRoom: RoomConfig = {
        ...s.room,
        width: nextW,
        depth: nextD,
        polygon,
      };
      const nextData: SpaceStateData = {
        room: nextRoom,
        items: s.items,
        openings: s.openings,
        inventory: s.inventory,
        rearrangeMode: s.rearrangeMode,
        environment: s.environment,
      };
      if (commitHistory) {
        pushAndSave(nextData);
      } else {
        persistState(nextData);
        set((prev) => ({
          room: nextRoom,
          lastChangeSource: 'local',
          revision: prev.revision + 1,
        }));
      }
    },

    applyFloorShapePreset: (preset) => {
      const s = get();
      const poly = buildFloorShapePreset(preset, s.room.width, s.room.depth);
      get().setRoomPolygon(poly, true);
    },

    loadPreset: (presetId) => {
      const preset = ROOM_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const cloned = cloneState(preset.state);
      set({ selection: null });
      pushAndSave({
        ...cloned,
        inventory: [],
        rearrangeMode: false,
      });
    },

    clearRoom: () => {
      const s = get();
      set({ selection: null });
      pushAndSave({
        room: s.room,
        items: [],
        openings: s.openings,
        inventory: s.inventory,
        rearrangeMode: s.rearrangeMode,
      });
    },

    addItemFromCatalog: (catalogItem, options) => {
      const s = get();
      const id = generateId('item');
      const trimmed = options?.customName?.trim();
      const finalName = trimmed
        ? trimmed
        : getNextAutoName(catalogItem.archetype, catalogItem.name, s.items, s.inventory);

      // If adding a stackable prop while a desk/shelf/counter is selected, place it directly onto that surface!
      let spawnX = options?.x !== undefined ? options.x : Math.round(s.room.width / 2);
      let spawnZ = options?.z !== undefined ? options.z : Math.round(s.room.depth / 2);
      let spawnRot = 0;

      if (
        options?.x === undefined &&
        catalogItem.stackable &&
        s.selection?.kind === 'item'
      ) {
        const selItem = s.items.find((i) => i.id === s.selection?.id);
        if (selItem && isSurfaceFurniture(selItem)) {
          const jitter = ((s.items.length % 5) - 2) * 12;
          const rad = degToRad(selItem.rotation);
          spawnX = Math.round(selItem.x + Math.cos(rad) * jitter);
          spawnZ = Math.round(selItem.z + Math.sin(rad) * jitter);
          spawnRot = selItem.rotation;
        }
      }

      const tempItem: PlacedItem = {
        id,
        catalogId: catalogItem.id,
        name: finalName,
        category: catalogItem.category,
        archetype: catalogItem.archetype,
        x: spawnX,
        z: spawnZ,
        elevation: catalogItem.elevation ?? 0,
        width: catalogItem.width,
        depth: catalogItem.depth,
        height: catalogItem.height,
        rotation: spawnRot,
        color: catalogItem.color,
        accentColor: catalogItem.accentColor,
      };

      if (isStackableProp(tempItem)) {
        tempItem.elevation = computeAutoSurfaceElevation(tempItem, spawnX, spawnZ, s.items);
      }

      // Put rugs at the start of items array so they render underneath furniture in 2D!
      const nextItems =
        tempItem.archetype === 'rug-rect' || tempItem.archetype === 'rug-round'
          ? [tempItem, ...s.items]
          : [...s.items, tempItem];

      set({ selection: { kind: 'item', id } });
      pushAndSave({
        room: s.room,
        items: nextItems,
        openings: s.openings,
      });
      return id;
    },

    addCustomItem: (spec) => {
      const s = get();
      const id = generateId('custom');
      const trimmed = spec.name.trim();
      const finalName = trimmed
        ? trimmed
        : getNextAutoName('custom-box', '커스텀 가구', s.items, s.inventory);

      const newItem: PlacedItem = {
        id,
        catalogId: 'custom-box',
        name: finalName,
        category: 'storage',
        archetype: 'custom-box',
        x: Math.round(s.room.width / 2),
        z: Math.round(s.room.depth / 2),
        elevation: 0,
        width: Math.max(10, spec.width),
        depth: Math.max(10, spec.depth),
        height: Math.max(10, spec.height),
        rotation: 0,
        color: spec.color || '#60a5fa',
        accentColor: '#1e293b',
      };
      set({ selection: { kind: 'item', id } });
      pushAndSave({
        room: s.room,
        items: [...s.items, newItem],
        openings: s.openings,
      });
      return id;
    },

    addScannedItems: (newItems) => {
      const s = get();
      if (newItems.length === 0) return;
      pushAndSave({
        room: s.room,
        items: [...s.items, ...newItems],
        openings: s.openings,
      });
    },

    updateItem: (id, partial, commitHistory = false) => {
      const s = get();
      const orig = s.items.find((i) => i.id === id);
      if (!orig) return;

      const nextRot =
        partial.rotation !== undefined
          ? ((partial.rotation % 360) + 360) % 360
          : orig.rotation;
      const nextX = partial.x ?? orig.x;
      const nextZ = partial.z ?? orig.z;
      const movedXZ = partial.x !== undefined || partial.z !== undefined;
      const rotated = partial.rotation !== undefined && nextRot !== orig.rotation;

      // Auto surface elevation when moving stackable props across desks/shelves/floor
      let nextElevation = partial.elevation ?? orig.elevation;
      if (movedXZ && partial.elevation === undefined && isStackableProp(orig)) {
        nextElevation = computeAutoSurfaceElevation(orig, nextX, nextZ, s.items);
      }

      // If user manually drags a tucked chair, untuck it
      let nextTuckedIn = partial.tuckedIn ?? orig.tuckedIn;
      if (movedXZ && partial.tuckedIn === undefined && orig.tuckedIn) {
        nextTuckedIn = false;
      }

      // Identify child items riding on/under this surface or desk (tucked chairs + tabletop props)
      const deltaX = nextX - orig.x;
      const deltaZ = nextZ - orig.z;
      const deltaRotRad = degToRad(nextRot - orig.rotation);
      const carryChildren = (movedXZ || rotated) && isSurfaceFurniture(orig);

      const nextItems = s.items.map((item) => {
        if (item.id === id) {
          return {
            ...item,
            ...partial,
            x: nextX,
            z: nextZ,
            width: Math.max(8, Math.min(1500, partial.width ?? item.width)),
            depth: Math.max(4, Math.min(1500, partial.depth ?? item.depth)),
            height: Math.max(1, Math.min(600, partial.height ?? item.height)),
            elevation: Math.max(0, Math.min(400, nextElevation)),
            rotation: nextRot,
            tuckedIn: nextTuckedIn,
          };
        }

        if (carryChildren && !item.locked) {
          const isTuckedChild = item.tuckedIn && item.tuckedDeskId === orig.id;
          const isStackedChild =
            isStackableProp(item) &&
            Math.abs(item.elevation - (orig.elevation + orig.height)) <= 6 &&
            isPointOverItem(item.x, item.z, orig, 2);

          if (isTuckedChild || isStackedChild) {
            const relX = item.x - orig.x;
            const relZ = item.z - orig.z;
            const rotX = relX * Math.cos(deltaRotRad) - relZ * Math.sin(deltaRotRad);
            const rotZ = relX * Math.sin(deltaRotRad) + relZ * Math.cos(deltaRotRad);
            return {
              ...item,
              x: Math.round((orig.x + deltaX + rotX) * 10) / 10,
              z: Math.round((orig.z + deltaZ + rotZ) * 10) / 10,
              rotation: (((item.rotation + (nextRot - orig.rotation)) % 360) + 360) % 360,
            };
          }
        }

        return item;
      });

      const nextData: SpaceStateData = {
        room: s.room,
        items: nextItems,
        openings: s.openings,
        inventory: s.inventory,
        rearrangeMode: s.rearrangeMode,
      };
      if (commitHistory) {
        pushAndSave(nextData);
      } else {
        persistState(nextData);
        set((prev) => ({
          items: nextItems,
          lastChangeSource: 'local',
          revision: prev.revision + 1,
        }));
      }
    },

    toggleChairTuck: (chairId) => {
      const s = get();
      const chair = s.items.find((i) => i.id === chairId);
      if (!chair || !isTuckableChair(chair)) return false;
      const desk = findNearestDeskForChair(chair, s.items);
      if (!desk) return false;

      const shouldTuckIn = !chair.tuckedIn;
      const pose = computeChairTuckPose(chair, desk, shouldTuckIn);
      const nextItems = s.items.map((item) =>
        item.id === chairId
          ? {
              ...item,
              x: pose.x,
              z: pose.z,
              rotation: pose.rotation,
              tuckedIn: shouldTuckIn,
              tuckedDeskId: desk.id,
            }
          : item
      );
      pushAndSave({
        room: s.room,
        items: nextItems,
        openings: s.openings,
      });
      return true;
    },

    tuckChairsAroundDesk: (deskId, tuckIn) => {
      const s = get();
      const desk = s.items.find((i) => i.id === deskId);
      if (!desk || !isDeskOrTable(desk)) return 0;

      let count = 0;
      const nextItems = s.items.map((item) => {
        if (!isTuckableChair(item) || item.locked) return item;
        const nearest = findNearestDeskForChair(item, s.items);
        if (!nearest || nearest.id !== deskId) return item;
        count++;
        const pose = computeChairTuckPose(item, desk, tuckIn);
        return {
          ...item,
          x: pose.x,
          z: pose.z,
          rotation: pose.rotation,
          tuckedIn: tuckIn,
          tuckedDeskId: desk.id,
        };
      });

      if (count > 0) {
        pushAndSave({
          room: s.room,
          items: nextItems,
          openings: s.openings,
        });
      }
      return count;
    },

    duplicateItem: (id) => {
      const s = get();
      const target = s.items.find((i) => i.id === id);
      if (!target) return;
      const newId = generateId('item');
      const nextName = getNextAutoName(target.archetype, target.name, s.items, s.inventory);
      const copy: PlacedItem = {
        ...target,
        id: newId,
        name: nextName,
        x: Math.min(s.room.width - 20, target.x + 25),
        z: Math.min(s.room.depth - 20, target.z + 25),
        locked: false,
      };
      set({ selection: { kind: 'item', id: newId } });
      pushAndSave({
        room: s.room,
        items: [...s.items, copy],
        openings: s.openings,
      });
    },

    removeItem: (id) => {
      const s = get();
      // In rearrange mode, removing an item from the room stashes it into the inventory tray
      // so exact-dimension owned items are never accidentally lost!
      if (s.rearrangeMode) {
        get().stashItemToInventory(id);
        return;
      }
      const nextItems = s.items.filter((i) => i.id !== id);
      if (s.selection?.kind === 'item' && s.selection.id === id) {
        set({ selection: null });
      }
      pushAndSave({
        room: s.room,
        items: nextItems,
        openings: s.openings,
      });
    },

    // ======================== REARRANGE / INVENTORY ========================
    enterRearrangeMode: () => {
      const s = get();
      pushAndSave({
        room: s.room,
        items: s.items,
        openings: s.openings,
        inventory: s.inventory,
        rearrangeMode: true,
      });
    },

    stashItemToInventory: (id) => {
      const s = get();
      const target = s.items.find((i) => i.id === id);
      if (!target) return;
      const nextItems = s.items.filter((i) => i.id !== id);
      const invItem: InventoryItem = {
        ...target,
        locked: false,
        disposition: 'store',
        dispositionNote: '',
      };
      if (s.selection?.kind === 'item' && s.selection.id === id) {
        set({ selection: null });
      }
      pushAndSave({
        room: s.room,
        items: nextItems,
        openings: s.openings,
        inventory: [...s.inventory, invItem],
        rearrangeMode: true,
      });
    },

    stashAllToInventory: () => {
      const s = get();
      if (s.items.length === 0) return;
      const stashed: InventoryItem[] = s.items.map((item) => ({
        ...item,
        locked: false,
        disposition: 'store',
        dispositionNote: '',
      }));
      set({ selection: null });
      pushAndSave({
        room: s.room,
        items: [],
        openings: s.openings,
        inventory: [...s.inventory, ...stashed],
        rearrangeMode: true,
      });
    },

    placeFromInventory: (id, pos) => {
      const s = get();
      const target = s.inventory.find((i) => i.id === id);
      if (!target) return;
      const { disposition: _d, dispositionNote: _n, ...placedBase } = target;
      const placed: PlacedItem = {
        ...placedBase,
        x: pos ? pos.x : Math.min(Math.max(target.width / 2, target.x), Math.max(target.width / 2, s.room.width - target.width / 2)),
        z: pos ? pos.z : Math.min(Math.max(target.depth / 2, target.z), Math.max(target.depth / 2, s.room.depth - target.depth / 2)),
      };
      const nextInv = s.inventory.filter((i) => i.id !== id);
      set({ selection: { kind: 'item', id: placed.id } });
      pushAndSave({
        room: s.room,
        items: [...s.items, placed],
        openings: s.openings,
        inventory: nextInv,
        rearrangeMode: s.rearrangeMode,
      });
    },

    updateInventoryItem: (id, partial) => {
      const s = get();
      const nextInv = s.inventory.map((item) =>
        item.id === id ? { ...item, ...partial } : item
      );
      const nextData: SpaceStateData = {
        room: s.room,
        items: s.items,
        openings: s.openings,
        inventory: nextInv,
        rearrangeMode: s.rearrangeMode,
      };
      persistState(nextData);
      set((prev) => ({
        inventory: nextInv,
        lastChangeSource: 'local',
        revision: prev.revision + 1,
      }));
    },

    removeInventoryItem: (id) => {
      const s = get();
      const nextInv = s.inventory.filter((i) => i.id !== id);
      pushAndSave({
        room: s.room,
        items: s.items,
        openings: s.openings,
        inventory: nextInv,
        rearrangeMode: s.rearrangeMode,
      });
    },

    finalizeRearrange: () => {
      const s = get();
      pushAndSave({
        room: s.room,
        items: s.items,
        openings: s.openings,
        inventory: s.inventory,
        rearrangeMode: false,
      });
    },

    // ======================== OPENINGS ========================
    addOpening: (type, wall = 'south') => {
      const s = get();
      const id = generateId(type === 'window' ? 'win' : 'door');
      const wallLen = wall === 'north' || wall === 'south' ? s.room.width : s.room.depth;
      const isWin = type === 'window';
      const defaultWidth =
        type === 'double' ? 160 : type === 'sliding' ? 120 : isWin ? 150 : 90;

      const labels: Record<DoorType, string> = {
        single: '여닫이문',
        double: '양개문',
        sliding: '미닫이문',
        folding: '폴딩도어',
        window: '창문',
      };

      const newOpening: WallOpening = {
        id,
        name: labels[type],
        type,
        wall,
        offset: Math.round(wallLen / 2),
        width: Math.min(defaultWidth, wallLen - 20),
        height: isWin ? 130 : 210,
        sillHeight: isWin ? 90 : 0,
        swingDirection: 'inward',
        hingeSide: 'left',
        maxOpenAngle: isWin ? 0 : 90,
        openRatio: isWin ? 0 : 0.75,
        color: isWin ? '#7dd3fc' : '#b08968',
      };

      set({ selection: { kind: 'opening', id } });
      pushAndSave({
        room: s.room,
        items: s.items,
        openings: [...s.openings, newOpening],
      });
      return id;
    },

    updateOpening: (id, partial, commitHistory = false) => {
      const s = get();
      const nextOpenings = s.openings.map((op) => {
        if (op.id !== id) return op;
        const merged: WallOpening = {
          ...op,
          ...partial,
          width: Math.max(40, Math.min(500, partial.width ?? op.width)),
          height: Math.max(40, Math.min(s.room.height - 10, partial.height ?? op.height)),
          openRatio: Math.max(0, Math.min(1, partial.openRatio ?? op.openRatio)),
          maxOpenAngle: Math.max(0, Math.min(180, partial.maxOpenAngle ?? op.maxOpenAngle)),
        };
        merged.offset = clampOpeningOffset(merged, s.room);
        return merged;
      });
      const nextData: SpaceStateData = {
        room: s.room,
        items: s.items,
        openings: nextOpenings,
        inventory: s.inventory,
        rearrangeMode: s.rearrangeMode,
      };
      if (commitHistory) {
        pushAndSave(nextData);
      } else {
        persistState(nextData);
        set((prev) => ({
          openings: nextOpenings,
          lastChangeSource: 'local',
          revision: prev.revision + 1,
        }));
      }
    },

    toggleDoorOpen: (id) => {
      const s = get();
      const target = s.openings.find((o) => o.id === id);
      if (!target || target.type === 'window') return;
      const nextRatio = target.openRatio > 0.1 ? 0 : 0.9;
      get().updateOpening(id, { openRatio: nextRatio }, true);
    },

    toggleAllDoors: (open) => {
      const s = get();
      const nextOpenings = s.openings.map((o) =>
        o.type === 'window' ? o : { ...o, openRatio: open ? 0.9 : 0 }
      );
      pushAndSave({
        room: s.room,
        items: s.items,
        openings: nextOpenings,
      });
    },

    removeOpening: (id) => {
      const s = get();
      const nextOpenings = s.openings.filter((o) => o.id !== id);
      if (s.selection?.kind === 'opening' && s.selection.id === id) {
        set({ selection: null });
      }
      pushAndSave({
        room: s.room,
        items: s.items,
        openings: nextOpenings,
      });
    },

    commitSnapshot: () => {
      const s = get();
      pushAndSave({
        room: s.room,
        items: s.items,
        openings: s.openings,
        inventory: s.inventory,
        rearrangeMode: s.rearrangeMode,
      });
    },

    undo: () => {
      const s = get();
      if (s.historyIndex <= 0) return;
      const nextIndex = s.historyIndex - 1;
      const snap = cloneState(s.history[nextIndex]);
      persistState(snap);
      set((prev) => ({
        room: snap.room,
        items: snap.items,
        openings: snap.openings,
        inventory: snap.inventory ?? [],
        rearrangeMode: snap.rearrangeMode ?? false,
        historyIndex: nextIndex,
        lastChangeSource: 'local',
        revision: prev.revision + 1,
      }));
    },

    redo: () => {
      const s = get();
      if (s.historyIndex >= s.history.length - 1) return;
      const nextIndex = s.historyIndex + 1;
      const snap = cloneState(s.history[nextIndex]);
      persistState(snap);
      set((prev) => ({
        room: snap.room,
        items: snap.items,
        openings: snap.openings,
        inventory: snap.inventory ?? [],
        rearrangeMode: snap.rearrangeMode ?? false,
        historyIndex: nextIndex,
        lastChangeSource: 'local',
        revision: prev.revision + 1,
      }));
    },

    applyRemoteState: (state) => {
      const migrated = migrateProjectJSON(state);
      const normalized = migrated ? migrated.state : cloneState(state);
      const ts = normalized.updatedAt ?? Date.now();
      const s = get();
      // Preserve previous local state in undo history before applying remote state
      const prevSnap = cloneState(s.exportStateData());
      const nextHistory = [...s.history.slice(0, s.historyIndex + 1), prevSnap, normalized].slice(-40);
      persistState({ ...normalized, updatedAt: ts });
      set((prev) => ({
        room: normalized.room,
        items: normalized.items,
        openings: normalized.openings,
        inventory: normalized.inventory ?? [],
        rearrangeMode: normalized.rearrangeMode ?? false,
        environment: normalized.environment
          ? { ...DEFAULT_ENVIRONMENT, ...normalized.environment }
          : prev.environment,
        selection: null,
        editingFloorShape: false,
        history: nextHistory,
        historyIndex: nextHistory.length - 1,
        lastChangeSource: 'remote',
        revision: prev.revision + 1,
        updatedAt: ts,
        sessionCode: normalized.sessionCode ?? prev.sessionCode,
      }));
    },

    importProjectJSON: (rawInput) => {
      const migrated = migrateProjectJSON(rawInput);
      if (!migrated) return null;
      set({ selection: null, editingFloorShape: false });
      pushAndSave(
        {
          ...migrated.state,
          updatedAt: Date.now(),
        },
        'local'
      );
      return migrated;
    },

    setSessionCode: (code) => {
      set({ sessionCode: code });
      persistState(get().exportStateData());
    },

    flushToStorage: () => {
      persistState(get().exportStateData());
    },

    exportStateData: () => {
      const s = get();
      return cloneState({
        room: s.room,
        items: s.items,
        openings: s.openings,
        inventory: s.inventory,
        rearrangeMode: s.rearrangeMode,
        environment: s.environment,
        updatedAt: s.updatedAt,
        sessionCode: s.sessionCode,
      });
    },
  };
});

export function findCatalogItem(catalogId: string): CatalogItem | undefined {
  return FURNITURE_CATALOG.find((c) => c.id === catalogId);
}
