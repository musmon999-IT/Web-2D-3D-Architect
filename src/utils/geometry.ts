import { ApartmentProject, Opening, Room, WallSide } from '../types/apartment';

export function snapToGrid(value: number, step = 0.1): number {
  return Math.round(value / step) * step;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatMeters(value: number): string {
  return `${value.toFixed(2)} м`;
}

export function formatArea(value: number): string {
  return `${value.toFixed(1)} м²`;
}

export function getRoomArea(room: Room): number {
  return room.width * room.depth;
}

export function getRoomPerimeter(room: Room): number {
  return 2 * (room.width + room.depth);
}

export function getTotalArea(rooms: Room[]): number {
  return rooms.reduce((sum, r) => sum + getRoomArea(r), 0);
}

export function getLivingArea(rooms: Room[]): number {
  return rooms
    .filter((r) => r.type === 'living' || r.type === 'bedroom' || r.type === 'study')
    .reduce((sum, r) => sum + getRoomArea(r), 0);
}

export function getProjectBounds(rooms: Room[]): {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  width: number;
  depth: number;
  centerX: number;
  centerZ: number;
} {
  if (rooms.length === 0) {
    return {
      minX: 0,
      minZ: 0,
      maxX: 6,
      maxZ: 5,
      width: 6,
      depth: 5,
      centerX: 3,
      centerZ: 2.5,
    };
  }
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const r of rooms) {
    minX = Math.min(minX, r.x);
    minZ = Math.min(minZ, r.z);
    maxX = Math.max(maxX, r.x + r.width);
    maxZ = Math.max(maxZ, r.z + r.depth);
  }
  return {
    minX,
    minZ,
    maxX,
    maxZ,
    width: maxX - minX,
    depth: maxZ - minZ,
    centerX: (minX + maxX) / 2,
    centerZ: (minZ + maxZ) / 2,
  };
}

export function getWallLength(room: Room, wall: WallSide): number {
  return wall === 'north' || wall === 'south' ? room.width : room.depth;
}

export function clampOpeningOffset(
  opening: Pick<Opening, 'offset' | 'width'>,
  wallLength: number,
  margin = 0.1
): number {
  const maxOffset = Math.max(margin, wallLength - opening.width - margin);
  return round2(Math.min(Math.max(opening.offset, margin), maxOffset));
}

export function createId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function cloneProject(project: ApartmentProject): ApartmentProject {
  return JSON.parse(JSON.stringify(project)) as ApartmentProject;
}

export const WALL_SIDE_LABELS: Record<WallSide, string> = {
  north: 'Верхняя (Север)',
  south: 'Нижняя (Юг)',
  west: 'Левая (Запад)',
  east: 'Правая (Восток)',
};
