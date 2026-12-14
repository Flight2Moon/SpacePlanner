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
  SpaceStateData,
  SwingDirection,
  WallOpening,
  WallSide,
} from '../types/space';

/** Formats current local date-time as YYYYMMDD_HHmmss for unique export filenames. */
export function formatFileTimestamp(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(
    d.getMinutes()
  )}${pad(d.getSeconds())}`;
}

// Compact tuple schema to keep share links short (~400-750 chars for typical rooms)
interface CompactPayload {
  v: 1;
  t: number; // issuedAt epoch ms
  r: [
    string, // name
    number, // width
    number, // depth
    number, // height
    number, // wallThickness
    string, // floorColor
    string, // wallColor
    [number, number][] | 0 // polygon or 0
  ];
  // [catalogId, name, x, z, elev, w, d, h, rot, color, accentColor, flags(lock|tuck), category?, archetype?]
  i: unknown[][];
  // [name, type, wall, offset, w, h, sill, swing, hinge, maxAng, openRatio, color]
  o: unknown[][];
  // leftover inventory
  inv?: unknown[][];
  env?: Partial<EnvironmentConfig>;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function packItem(it: PlacedItem): unknown[] {
  const cat = FURNITURE_CATALOG.find((c) => c.id === it.catalogId);
  const flags = (it.locked ? 1 : 0) | (it.tuckedIn ? 2 : 0);
  const base: unknown[] = [
    it.catalogId,
    it.name,
    round1(it.x),
    round1(it.z),
    round1(it.elevation),
    round1(it.width),
    round1(it.depth),
    round1(it.height),
    round1(it.rotation),
    it.color,
    it.accentColor || '',
    flags,
  ];
  if (!cat) {
    base.push(it.category, it.archetype);
  }
  return base;
}

function unpackItem(arr: unknown[], idx: number): PlacedItem {
  const catalogId = String(arr[0] || 'custom-box');
  const cat = FURNITURE_CATALOG.find((c) => c.id === catalogId);
  const flags = Number(arr[11] || 0);
  return {
    id: `item-sh-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    catalogId,
    name: String(arr[1] || cat?.name || '가구'),
    category: (cat?.category ?? (arr[12] as ItemCategory) ?? 'decor'),
    archetype: (cat?.archetype ?? (arr[13] as MeshArchetype) ?? 'custom-box'),
    x: Number(arr[2] ?? 100),
    z: Number(arr[3] ?? 100),
    elevation: Number(arr[4] ?? 0),
    width: Number(arr[5] ?? cat?.width ?? 60),
    depth: Number(arr[6] ?? cat?.depth ?? 60),
    height: Number(arr[7] ?? cat?.height ?? 75),
    rotation: Number(arr[8] ?? 0),
    color: String(arr[9] || cat?.color || '#f3d5b5'),
    accentColor: arr[10] ? String(arr[10]) : cat?.accentColor,
    locked: Boolean(flags & 1),
    tuckedIn: Boolean(flags & 2),
  };
}

function packState(state: SpaceStateData): CompactPayload {
  const poly =
    state.room.polygon && state.room.polygon.length >= 3
      ? state.room.polygon.map((p): [number, number] => [round1(p.x), round1(p.z)])
      : 0;

  const payload: CompactPayload = {
    v: 1,
    t: Date.now(),
    r: [
      state.room.name,
      round1(state.room.width),
      round1(state.room.depth),
      round1(state.room.height),
      round1(state.room.wallThickness),
      state.room.floorColor,
      state.room.wallColor,
      poly,
    ],
    i: state.items.map(packItem),
    o: state.openings.map((op) => [
      op.name,
      op.type,
      op.wall,
      round1(op.offset),
      round1(op.width),
      round1(op.height),
      round1(op.sillHeight),
      op.swingDirection,
      op.hingeSide,
      round1(op.maxOpenAngle),
      round1(op.openRatio),
      op.color,
    ]),
  };

  if (state.inventory && state.inventory.length > 0) {
    payload.inv = state.inventory.map((inv) => [
      ...packItem(inv),
      inv.disposition || 'store',
      inv.dispositionNote || '',
    ]);
  }
  if (state.environment) {
    payload.env = state.environment;
  }
  return payload;
}

function unpackState(payload: CompactPayload): SpaceStateData {
  const r = payload.r;
  const polyRaw = r[7];
  const polygon =
    Array.isArray(polyRaw) && polyRaw.length >= 3
      ? polyRaw.map((pt) => ({ x: Number(pt[0]), z: Number(pt[1]) }))
      : undefined;

  const items = (payload.i || []).map((arr, idx) => unpackItem(arr, idx));
  const openings: WallOpening[] = (payload.o || []).map((arr, idx) => ({
    id: `op-sh-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    name: String(arr[0] || '문'),
    type: (arr[1] as DoorType) || 'single',
    wall: (arr[2] as WallSide) || 'south',
    offset: Number(arr[3] ?? 100),
    width: Number(arr[4] ?? 90),
    height: Number(arr[5] ?? 210),
    sillHeight: Number(arr[6] ?? 0),
    swingDirection: (arr[7] as SwingDirection) || 'inward',
    hingeSide: (arr[8] as HingeSide) || 'left',
    maxOpenAngle: Number(arr[9] ?? 90),
    openRatio: Number(arr[10] ?? 0.5),
    color: String(arr[11] || '#d4a373'),
  }));

  const inventory: InventoryItem[] = (payload.inv || []).map((arr, idx) => {
    const base = unpackItem(arr, idx + 500);
    const tailOffset = arr.length >= 16 ? 14 : 12;
    return {
      ...base,
      disposition: (arr[tailOffset] as LeftoverDisposition) || 'store',
      dispositionNote: String(arr[tailOffset + 1] || ''),
    };
  });

  return {
    room: {
      name: String(r[0] || '공유된 공간'),
      width: Number(r[1] ?? 400),
      depth: Number(r[2] ?? 340),
      height: Number(r[3] ?? 255),
      wallThickness: Number(r[4] ?? 14),
      floorColor: String(r[5] || '#eadbc8'),
      wallColor: String(r[6] || '#fff9f2'),
      polygon,
    },
    items,
    openings,
    inventory,
    environment: payload.env as EnvironmentConfig | undefined,
    updatedAt: payload.t || Date.now(),
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function compressBytes(input: Uint8Array): Promise<{ prefix: 'd' | 'u'; data: Uint8Array }> {
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      writer.write(input as unknown as BufferSource);
      writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return { prefix: 'd', data: new Uint8Array(buf) };
    } catch {
      // fall through to uncompressed
    }
  }
  return { prefix: 'u', data: input };
}

async function decompressBytes(prefix: string, data: Uint8Array): Promise<Uint8Array> {
  if (prefix === 'd' && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(data as unknown as BufferSource);
    writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
  }
  return data;
}

export function tryUnpackCompactPayload(raw: unknown): SpaceStateData | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const candidate = raw as Partial<CompactPayload>;
  if (candidate.v === 1 && Array.isArray(candidate.r) && Array.isArray(candidate.i)) {
    try {
      return unpackState(candidate as CompactPayload);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Generates a self-contained shareable snapshot URL (#share=...) that anyone can open
 * anytime (even when the creator is offline) to view and continue editing!
 */
export async function createSnapshotShareUrl(state: SpaceStateData): Promise<string> {
  const json = JSON.stringify(packState(state));
  const utf8 = new TextEncoder().encode(json);
  const { prefix, data } = await compressBytes(utf8);
  const token = `${prefix}.${bytesToBase64Url(data)}`;

  const url = new URL(window.location.href);
  url.searchParams.delete('room');
  url.hash = `share=${token}`;
  return url.toString();
}

/**
 * Checks if the current URL contains a `#share=...` snapshot token.
 * If present, decodes and returns the full SpaceStateData + issuedAt timestamp.
 */
export async function extractSharedStateFromUrl(): Promise<{
  state: SpaceStateData;
  issuedAt: number;
} | null> {
  const hash = window.location.hash;
  if (!hash || !hash.includes('share=')) return null;

  const match = hash.match(/share=([du])\.([A-Za-z0-9_-]+)/);
  if (!match) return null;

  try {
    const [, prefix, encoded] = match;
    const rawBytes = base64UrlToBytes(encoded);
    const utf8 = await decompressBytes(prefix, rawBytes);
    const json = new TextDecoder().decode(utf8);
    const payload = JSON.parse(json) as CompactPayload;
    if (!payload || payload.v !== 1 || !Array.isArray(payload.r)) return null;
    const state = unpackState(payload);
    return { state, issuedAt: payload.t || Date.now() };
  } catch {
    return null;
  }
}
