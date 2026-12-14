export type UnitType = 'cm' | 'm' | 'mm';

export type ViewMode = '2d' | '3d' | 'split';

export type WallSide = 'north' | 'south' | 'east' | 'west';

export type DoorType = 'single' | 'double' | 'sliding' | 'folding' | 'window';

export type SwingDirection = 'inward' | 'outward';

export type HingeSide = 'left' | 'right';

export type ItemCategory =
  | 'decor'
  | 'desks'
  | 'chairs'
  | 'living'
  | 'storage'
  | 'appliances'
  | 'kitchen'
  | 'bathroom'
  | 'exhibition';

export type MeshArchetype =
  | 'desk-standard'
  | 'desk-lshape'
  | 'desk-standing'
  | 'desk-meeting'
  | 'desk-round'
  | 'desk-bar'
  | 'desk-reception'
  | 'desk-gaming'
  | 'desk-folding'
  | 'chair-office'
  | 'chair-gaming'
  | 'chair-dining'
  | 'chair-stool'
  | 'chair-armchair'
  | 'chair-bench'
  | 'sofa-2'
  | 'sofa-3'
  | 'sofa-lshape'
  | 'bed'
  | 'bookshelf'
  | 'wardrobe'
  | 'drawer'
  | 'tv-stand'
  | 'partition'
  | 'tv'
  | 'fridge'
  | 'fridge-double'
  | 'washer'
  | 'aircon-stand'
  | 'aircon-wall'
  | 'air-purifier'
  | 'monitor-pc'
  | 'printer'
  | 'water-purifier'
  | 'kitchen-sink'
  | 'kitchen-stove'
  | 'kitchen-island'
  | 'kitchen-cabinet'
  | 'toilet'
  | 'bathroom-sink'
  | 'bathtub'
  | 'shower-booth'
  | 'exhibition-booth'
  | 'showcase'
  | 'easel'
  | 'whiteboard'
  | 'projector-screen'
  | 'plant'
  | 'kiosk'
  | 'floor-lamp'
  | 'ceiling-light'
  | 'pendant-light'
  | 'spotlight'
  | 'pc-tower'
  | 'laptop'
  | 'keyboard-pad'
  | 'speakers'
  | 'desk-lamp'
  | 'book-stack'
  | 'book-row'
  | 'mug-cup'
  | 'mini-plant'
  | 'microwave'
  | 'coffee-machine'
  | 'toaster'
  | 'mini-fridge'
  | 'rug-rect'
  | 'rug-round'
  | 'beanbag'
  | 'wall-poster'
  | 'wall-shelf'
  | 'neon-sign'
  | 'standing-mirror'
  | 'guitar-stand'
  | 'cat-bed'
  | 'pillar'
  | 'custom-box';

export interface CatalogItem {
  id: string;
  name: string;
  category: ItemCategory;
  archetype: MeshArchetype;
  /** Default width in cm (X axis) */
  width: number;
  /** Default depth in cm (Z axis) */
  depth: number;
  /** Default height in cm (Y axis) */
  height: number;
  /** Default elevation from floor in cm */
  elevation?: number;
  color: string;
  accentColor?: string;
  description?: string;
  tags?: string[];
  /** Automatically snaps onto top of desks/tables/shelves/counters when moved */
  stackable?: boolean;
}

export interface PlacedItem {
  id: string;
  catalogId: string;
  name: string;
  category: ItemCategory;
  archetype: MeshArchetype;
  /** Center X position in cm (0 = west wall inner face, room.width = east wall inner face) */
  x: number;
  /** Center Z position in cm (0 = north wall inner face, room.depth = south wall inner face) */
  z: number;
  /** Elevation from floor in cm */
  elevation: number;
  /** Width in cm */
  width: number;
  /** Depth in cm */
  depth: number;
  /** Height in cm */
  height: number;
  /** Rotation in degrees (0-359, clockwise in 2D top-down) */
  rotation: number;
  color: string;
  accentColor?: string;
  locked?: boolean;
  /** True when a chair is tucked neatly underneath a desk/table */
  tuckedIn?: boolean;
  /** ID of the desk/table this chair is tucked into */
  tuckedDeskId?: string;
}

export interface WallOpening {
  id: string;
  name: string;
  type: DoorType;
  wall: WallSide;
  /** Distance in cm from the left/top start of that wall to the center of the opening */
  offset: number;
  /** Width of opening in cm */
  width: number;
  /** Height of opening in cm */
  height: number;
  /** Sill height from floor in cm (0 for doors, e.g. 90 for windows) */
  sillHeight: number;
  swingDirection: SwingDirection;
  hingeSide: HingeSide;
  /** Max opening angle in degrees (typically 90) */
  maxOpenAngle: number;
  /** Current open ratio 0 (closed) to 1 (fully open) */
  openRatio: number;
  color: string;
}

export interface Point2D {
  x: number;
  z: number;
}

export interface RoomConfig {
  name: string;
  /** Inner width in cm (X axis bounding span) */
  width: number;
  /** Inner depth in cm (Z axis bounding span) */
  depth: number;
  /** Ceiling height in cm (Y axis) */
  height: number;
  /** Wall thickness in cm */
  wallThickness: number;
  floorColor: string;
  wallColor: string;
  /** Optional custom floor plan polygon vertices (clockwise in cm). Defaults to rectangle if omitted. */
  polygon?: Point2D[];
}

export type LeftoverDisposition = 'dispose' | 'store' | 'relocate' | 'other';

export interface InventoryItem extends PlacedItem {
  disposition?: LeftoverDisposition;
  dispositionNote?: string;
}

export type SeasonType = 'spring' | 'summer' | 'autumn' | 'winter';

export interface EnvironmentConfig {
  /** Compass direction (degrees) that the TOP (north wall) of the floor plan faces:
   *  0 = North (북향), 90 = East (동향), 180 = South (남향), 270 = West (서향) */
  facingDeg: number;
  sunEnabled: boolean;
  /** Hour of day 6.0 to 19.5 */
  timeOfDay: number;
  season: SeasonType;
  lightingEnabled: boolean;
  /** Ambient darkness for interior light testing (0 = daylight, 1 = night) */
  nightMode: boolean;
  windEnabled: boolean;
  /** Wind blowing FROM compass direction in degrees (0=N, 90=E, 180=S, 270=W) */
  windFromDeg: number;
  /** Wind speed 1..10 m/s */
  windSpeed: number;
}

export interface SpaceStateData {
  room: RoomConfig;
  items: PlacedItem[];
  openings: WallOpening[];
  inventory?: InventoryItem[];
  rearrangeMode?: boolean;
  environment?: EnvironmentConfig;
  /** Epoch ms timestamp of the last local edit for smart sync across sessions */
  updatedAt?: number;
  /** Invite code this state was last synced under */
  sessionCode?: string;
}

export interface RoomPreset {
  id: string;
  name: string;
  description: string;
  state: SpaceStateData;
}

export interface CollisionInfo {
  itemCollisions: Set<string>;
  doorBlockedItems: Set<string>;
  blockedDoors: Set<string>;
  outOfBoundsItems: Set<string>;
}

export interface Collaborator {
  id: string;
  name: string;
  color: string;
  device: 'desktop' | 'mobile';
  isHost: boolean;
  joinedAt?: number;
}

export interface ScanDetection {
  id: string;
  cocoClass: string;
  score: number;
  bbox: [number, number, number, number]; // [x, y, width, height] in px
  catalogId: string;
  label: string;
  estimatedX: number; // cm
  estimatedZ: number; // cm
  rotation: number;
  selected: boolean;
}
