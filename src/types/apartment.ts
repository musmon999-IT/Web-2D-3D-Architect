export type RoomType =
  | 'living'
  | 'bedroom'
  | 'kitchen'
  | 'bathroom'
  | 'hallway'
  | 'balcony'
  | 'study';

export type FloorMaterial = 'oak' | 'walnut' | 'tile' | 'concrete';

export type WallColor = 'warm_white' | 'cool_gray' | 'sand' | 'sage';

export type WallSide = 'north' | 'south' | 'east' | 'west';

export type OpeningType = 'door' | 'window';

export type FurnitureKind =
  | 'sofa'
  | 'bed'
  | 'table'
  | 'kitchen_set'
  | 'wardrobe'
  | 'bathtub'
  | 'toilet'
  | 'desk';

export interface Room {
  id: string;
  name: string;
  type: RoomType;
  /** X coordinate of top-left corner in meters */
  x: number;
  /** Z coordinate of top-left corner in meters */
  z: number;
  /** Width along X axis in meters */
  width: number;
  /** Depth along Z axis in meters */
  depth: number;
  floorMaterial: FloorMaterial;
}

export interface Opening {
  id: string;
  roomId: string;
  wall: WallSide;
  type: OpeningType;
  /** Distance from start of the wall (left for N/S, top for E/W) in meters */
  offset: number;
  /** Width along the wall in meters */
  width: number;
  /** Opening height in meters */
  height: number;
  /** Sill height from floor in meters (0 for doors, ~0.85 for windows) */
  sillHeight: number;
}

export interface FurnitureItem {
  id: string;
  kind: FurnitureKind;
  name: string;
  /** Center X position in meters */
  x: number;
  /** Center Z position in meters */
  z: number;
  /** Base width in meters (when rotation is 0) */
  width: number;
  /** Base depth in meters (when rotation is 0) */
  depth: number;
  rotation: 0 | 90 | 180 | 270;
}

export interface ApartmentProject {
  id: string;
  name: string;
  ceilingHeight: number;
  wallThickness: number;
  wallColor: WallColor;
  rooms: Room[];
  openings: Opening[];
  furniture: FurnitureItem[];
}

export type SelectionTarget =
  | { kind: 'room'; id: string }
  | { kind: 'opening'; id: string }
  | { kind: 'furniture'; id: string }
  | null;

export type ViewMode = '2d' | '3d' | 'split';

export type WallCutMode = 'full' | 'cutaway' | 'low';

export type CameraPreset = 'iso' | 'top' | 'interior';
