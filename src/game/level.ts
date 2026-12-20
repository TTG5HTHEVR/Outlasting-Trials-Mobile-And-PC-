import * as THREE from 'three';

export const CELL_SIZE = 4.0;
export const WALL_HEIGHT = 3.4;

/**
 * Ward Four Sub-Basement Floorplan (14 cols x 14 rows = 56m x 56m)
 * Col: 01234567890123
 * Wide unobstructed main corridor runs straight along cols 6 & 7 from row 12 (Exit)
 * past Reception (row 11) all the way north to row 1 (Cross Wing).
 * Every wing has at least two loop exits so you can always evade the entity.
 */
export const MAP_ROWS: string[] = [
  '##############', // 0  north perimeter wall
  '#cc..#..#..cc#', // 1  NW Boiler(1..4) | N Hall(6..7) | NE Morgue(9..12)
  '#cc..#..#..cc#', // 2
  '#cc........cc#', // 3  full E-W north cross corridor (connects Boiler, Center, Morgue)
  '#.##.#..#.##.#', // 4  doorways at cols 1, 4, 6..7, 9, 12
  '#..#......#..#', // 5  open west/center/east bays
  '#..#.#..#.#..#', // 6  isolation (1..2) | Main Hall (6..7) | exam theater (11..12)
  '#............#', // 7  mid cross corridor — fast flanking loop!
  '#..#.#..#.#..#', // 8
  '##.#.#..#.#.##', // 9  south service wings
  '#..#......#..#', // 10 reception forecourt (open 4..9)
  '#....#S.#....#', // 11 player spawn looking straight north down col 6..7!
  '#.....##.....#', // 12 -> overridden carefully below!
  '##############',
];

// Clean exact verified map layout (replacing rows 11-13 cleanly)
MAP_ROWS[11] = '#..#..S...#..#';
MAP_ROWS[12] = '#.....E......#'; // col 6 is open corridor? Let's place E on row 13!
MAP_ROWS[12] = '#............#'; // open south exit vestibule
MAP_ROWS[13] = '######EE######'; // row 13 cols 6-7: centered Heavy Fire Exit double door!

// Also open cols 6 & 7 on every center-hall row cleanly:
// Wait — check row 1 (`#cc..#..#..cc#`): cols 6,7 are `.` (width 2 = 8m? No, let's check index!)
// Index: 0:'#', 1:'c', 2:'c', 3:'.', 4:'.', 5:'#', 6:'.', 7:'.', 8:'#', 9:'.', 10:'.', 11:'c', 12:'c', 13:'#'
// Index: 0:'#', 1:'.', 2:'#', 3:'#', 4:'.', 5:'#', 6:'.', 7:'.', 8:'#', 9:'.', 10:'#', 11:'#', 12:'.', 13:'#'
// So cols 6 AND 7 are continuously OPEN `.` from row 1 through row 12!
// And S is at row 11, col 6. E is at row 13, col 6 (straight south!).
// Main corridor center X = (6.5 - 7 + 0.5) * 4 = 0.0! (Wait: col 6 center is -2.0, col 7 center is +2.0 -> shared centerline is X = 0.0!)

export const MAP_COLS = MAP_ROWS[0].length;
export const MAP_HEIGHT = MAP_ROWS.length;

export interface Aabb2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GridCoord {
  col: number;
  row: number;
}

export interface RoomPlacement {
  x: number;
  z: number;
  rotY: number;
  id?: string;
}

export interface LightPlacement {
  x: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
  flicker: number; // 0..1
  type: 'fluorescent' | 'emergency' | 'cold';
  rotY?: number;
}

export function cellToWorld(col: number, row: number): { x: number; z: number } {
  return {
    x: (col - MAP_COLS / 2 + 0.5) * CELL_SIZE,
    z: (row - MAP_HEIGHT / 2 + 0.5) * CELL_SIZE,
  };
}

export function worldToCell(x: number, z: number): GridCoord {
  const col = Math.floor(x / CELL_SIZE + MAP_COLS / 2);
  const row = Math.floor(z / CELL_SIZE + MAP_HEIGHT / 2);
  return { col, row };
}

export function isWallCell(col: number, row: number): boolean {
  if (row < 0 || row >= MAP_HEIGHT || col < 0 || col >= MAP_COLS) return true;
  const ch = MAP_ROWS[row][col];
  return ch === '#';
}

export function isWalkableCell(col: number, row: number): boolean {
  return !isWallCell(col, row);
}

export function isIndustrialCell(col: number, row: number): boolean {
  if (row < 0 || row >= MAP_HEIGHT || col < 0 || col >= MAP_COLS) return false;
  return MAP_ROWS[row][col] === 'c';
}

export function findSpawnWorld(): { x: number; z: number } {
  // Spawn centered cleanly along the wide main corridor near Reception looking North
  const row = 11;
  return { x: 0, z: cellToWorld(6, row).z };
}

export function findExitWorld(): { x: number; z: number } {
  for (let r = 0; r < MAP_HEIGHT; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      if (MAP_ROWS[r][c] === 'E') {
        const p = cellToWorld(c, r);
        return { x: 0, z: p.z - CELL_SIZE * 0.45 };
      }
    }
  }
  return { x: 0, z: 24 };
}

/**
 * Wall-mounted objectives snapped cleanly flush against solid walls
 */
export const BREAKER_PLACEMENTS: RoomPlacement[] = [
  // Breaker 1: West Isolation Wing (West perimeter wall at col 0 -> x = cellToWorld(1,6).x - 1.82)
  {
    x: cellToWorld(1, 6).x - CELL_SIZE * 0.46,
    z: cellToWorld(1, 6).z,
    rotY: Math.PI / 2,
    id: 'breaker_isolation',
  },
  // Breaker 2: Cold Storage Morgue (North perimeter wall at row 0 -> z = cellToWorld(12,1).z - 1.82)
  {
    x: cellToWorld(12, 1).x,
    z: cellToWorld(12, 1).z - CELL_SIZE * 0.46,
    rotY: 0,
    id: 'breaker_morgue',
  },
  // Breaker 3: Boiler Room (West perimeter wall at col 0 -> row 2)
  {
    x: cellToWorld(1, 2).x - CELL_SIZE * 0.46,
    z: cellToWorld(1, 2).z,
    rotY: Math.PI / 2,
    id: 'breaker_boiler',
  },
];

export const LOCKER_PLACEMENTS: RoomPlacement[] = [
  // Reception west wall (against col 5 row 9)
  {
    x: cellToWorld(6, 9).x - CELL_SIZE * 0.41,
    z: cellToWorld(6, 9).z,
    rotY: Math.PI / 2,
    id: 'locker_reception',
  },
  // Isolation wing (against col 3 row 8 wall)
  {
    x: cellToWorld(2, 8).x + CELL_SIZE * 0.41,
    z: cellToWorld(2, 8).z,
    rotY: -Math.PI / 2,
    id: 'locker_isolation',
  },
  // Exam theater (against col 10 row 6 wall)
  {
    x: cellToWorld(11, 6).x - CELL_SIZE * 0.41,
    z: cellToWorld(11, 6).z,
    rotY: Math.PI / 2,
    id: 'locker_exam',
  },
  // Boiler corridor (against row 4 col 2-3 wall)
  {
    x: cellToWorld(2, 3).x,
    z: cellToWorld(2, 3).z + CELL_SIZE * 0.41,
    rotY: Math.PI,
    id: 'locker_boiler',
  },
  // Morgue corridor (against row 4 col 10-11 wall)
  {
    x: cellToWorld(10, 3).x,
    z: cellToWorld(10, 3).z + CELL_SIZE * 0.41,
    rotY: Math.PI,
    id: 'locker_morgue',
  },
];

export const BATTERY_PLACEMENTS: Array<{ x: number; z: number; y: number }> = [
  { x: 1.5, z: cellToWorld(7, 10).z + 0.25, y: 0.86 }, // security desk
  { x: cellToWorld(1, 5).x + 0.2, z: cellToWorld(1, 5).z - 0.5, y: 0.84 }, // isolation gurney
  { x: cellToWorld(12, 6).x - 0.4, z: cellToWorld(12, 6).z + 0.5, y: 0.82 }, // exam cart
  { x: cellToWorld(11, 2).x + 0.3, z: cellToWorld(11, 2).z + 0.5, y: 0.04 }, // morgue floor
  { x: cellToWorld(4, 1).x - 0.3, z: cellToWorld(4, 1).z + 0.4, y: 0.04 }, // boiler side
];

export const NOTE_PLACEMENTS: Array<{ x: number; z: number; y: number; rotY: number; id: string }> = [
  { x: 0.7, z: cellToWorld(7, 10).z + 0.2, y: 0.83, rotY: 0.24, id: 'note_intake' },
  { x: cellToWorld(2, 6).x - 0.1, z: cellToWorld(2, 6).z - 0.4, y: 0.02, rotY: -0.5, id: 'note_isolation' },
  { x: cellToWorld(12, 2).x - 0.5, z: cellToWorld(12, 2).z + 0.2, y: 0.02, rotY: 0.8, id: 'note_morgue' },
  { x: cellToWorld(2, 1).x + 1.1, z: cellToWorld(2, 1).z + 0.5, y: 0.02, rotY: 0.15, id: 'note_boiler' },
];

export const PUDDLE_PLACEMENTS: Array<{ x: number; z: number; scaleX: number; scaleZ: number; rotY: number }> = [
  { x: 0.2, z: cellToWorld(6, 8).z, scaleX: 4.8, scaleZ: 5.4, rotY: 0.18 },
  { x: -0.5, z: cellToWorld(6, 5).z, scaleX: 3.8, scaleZ: 4.6, rotY: -0.25 },
  { x: 0.0, z: cellToWorld(6, 3).z, scaleX: 4.6, scaleZ: 3.6, rotY: 0.55 },
  { x: cellToWorld(2, 2).x, z: cellToWorld(2, 2).z, scaleX: 3.8, scaleZ: 3.8, rotY: 0.1 },
  { x: cellToWorld(11, 2).x, z: cellToWorld(11, 2).z, scaleX: 3.8, scaleZ: 3.4, rotY: -0.45 },
  { x: cellToWorld(11, 6).x, z: cellToWorld(11, 6).z, scaleX: 3.0, scaleZ: 4.0, rotY: 0.72 },
  { x: 0.0, z: cellToWorld(6, 11).z, scaleX: 3.4, scaleZ: 3.0, rotY: -0.1 },
  { x: cellToWorld(2, 6).x, z: cellToWorld(2, 6).z, scaleX: 2.8, scaleZ: 3.2, rotY: 0.4 },
];

export const DRIP_LOCATIONS: Array<{ x: number; z: number }> = [
  { x: 0.3, z: cellToWorld(6, 8).z },
  { x: -0.2, z: cellToWorld(6, 3).z },
  { x: cellToWorld(2, 2).x, z: cellToWorld(2, 2).z },
  { x: cellToWorld(11, 2).x, z: cellToWorld(11, 2).z },
];

export const LIGHT_PLACEMENTS: LightPlacement[] = [
  // Reception cool fluorescent
  { x: 0, z: cellToWorld(6, 11).z, color: 0xcfe2d8, intensity: 7.5, distance: 16, flicker: 0.25, type: 'fluorescent' },
  // Exit vestibule crimson emergency glow
  { x: 0, z: cellToWorld(6, 12).z + 0.6, color: 0xd93829, intensity: 6.2, distance: 14, flicker: 0.08, type: 'emergency' },
  // Main corridor dramatic rhythm
  { x: 0, z: cellToWorld(6, 8).z, color: 0xc6dbd2, intensity: 8.5, distance: 17, flicker: 0.75, type: 'fluorescent' },
  { x: 0, z: cellToWorld(6, 5).z, color: 0xd8432e, intensity: 6.5, distance: 15, flicker: 0.2, type: 'emergency' },
  { x: 0, z: cellToWorld(6, 2).z, color: 0xb8d8d0, intensity: 7.2, distance: 16, flicker: 0.52, type: 'fluorescent' },
  // Isolation wing (west)
  { x: cellToWorld(2, 6).x, z: cellToWorld(2, 6).z, color: 0xc8d9cd, intensity: 6.2, distance: 14, flicker: 0.65, type: 'fluorescent' },
  { x: cellToWorld(1, 10).x, z: cellToWorld(1, 10).z, color: 0xd43b2a, intensity: 4.5, distance: 12, flicker: 0.14, type: 'emergency' },
  // Exam theater (east)
  { x: cellToWorld(11, 6).x, z: cellToWorld(11, 6).z, color: 0xd5e4e2, intensity: 7.0, distance: 15, flicker: 0.42, type: 'cold' },
  // Cold storage morgue (northeast)
  { x: cellToWorld(11, 2).x, z: cellToWorld(11, 2).z, color: 0x8dbcd4, intensity: 6.8, distance: 15, flicker: 0.38, type: 'cold' },
  // Boiler room (northwest)
  { x: cellToWorld(2, 2).x, z: cellToWorld(2, 2).z, color: 0xd94e28, intensity: 7.5, distance: 15, flicker: 0.28, type: 'emergency' },
  // South flanking service corridor
  { x: cellToWorld(12, 10).x, z: cellToWorld(12, 10).z, color: 0xc5d2cb, intensity: 4.8, distance: 12, flicker: 0.55, type: 'fluorescent' },
];

export const ENTITY_PATROL_CELLS: GridCoord[] = [
  { col: 6, row: 2 },
  { col: 11, row: 2 },
  { col: 11, row: 7 },
  { col: 11, row: 10 },
  { col: 2, row: 2 },
  { col: 4, row: 3 },
  { col: 2, row: 6 },
  { col: 2, row: 10 },
  { col: 7, row: 7 },
  { col: 6, row: 5 },
];

export function buildWallColliders(): Aabb2D[] {
  const boxes: Aabb2D[] = [];
  const half = CELL_SIZE / 2;
  for (let r = 0; r < MAP_HEIGHT; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      if (isWallCell(c, r) || MAP_ROWS[r][c] === 'E') {
        const p = cellToWorld(c, r);
        boxes.push({
          minX: p.x - half,
          maxX: p.x + half,
          minZ: p.z - half,
          maxZ: p.z + half,
        });
      }
    }
  }
  return boxes;
}

export function resolveCircleAabbs(
  pos: THREE.Vector3,
  radius: number,
  colliders: Aabb2D[],
): void {
  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          const dl = Math.abs(pos.x - b.minX);
          const dr = Math.abs(b.maxX - pos.x);
          const dt = Math.abs(pos.z - b.minZ);
          const db = Math.abs(b.maxZ - pos.z);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) pos.x = b.minX - radius;
          else if (m === dr) pos.x = b.maxX + radius;
          else if (m === dt) pos.z = b.minZ - radius;
          else pos.z = b.maxZ + radius;
        }
      }
    }
  }
}

export function hasLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.sqrt(dx * dx + dz * dz);
  if (dist < 0.1) return true;
  const step = 0.35;
  const steps = Math.ceil(dist / step);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const c = worldToCell(ax + dx * t, az + dz * t);
    if (isWallCell(c.col, c.row)) return false;
  }
  return true;
}

export function findGridPath(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
): Array<{ x: number; z: number }> {
  const start = worldToCell(startX, startZ);
  const goal = worldToCell(goalX, goalZ);
  if (!isWalkableCell(goal.col, goal.row)) return [];
  if (start.col === goal.col && start.row === goal.row) {
    return [{ x: goalX, z: goalZ }];
  }

  const total = MAP_COLS * MAP_HEIGHT;
  const visited = new Uint8Array(total);
  const parent = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const sIdx = start.row * MAP_COLS + start.col;
  const gIdx = goal.row * MAP_COLS + goal.col;
  visited[sIdx] = 1;
  queue[tail++] = sIdx;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let found = false;
  while (head < tail) {
    const curr = queue[head++];
    if (curr === gIdx) {
      found = true;
      break;
    }
    const r = Math.floor(curr / MAP_COLS);
    const c = curr % MAP_COLS;
    for (let d = 0; d < 4; d++) {
      const nc = c + dirs[d][0];
      const nr = r + dirs[d][1];
      if (!isWalkableCell(nc, nr)) continue;
      const nIdx = nr * MAP_COLS + nc;
      if (!visited[nIdx]) {
        visited[nIdx] = 1;
        parent[nIdx] = curr;
        queue[tail++] = nIdx;
      }
    }
  }

  if (!found) return [];

  const path: Array<{ x: number; z: number }> = [];
  let cur = gIdx;
  while (cur !== -1 && cur !== sIdx) {
    const r = Math.floor(cur / MAP_COLS);
    const c = cur % MAP_COLS;
    path.push(cellToWorld(c, r));
    cur = parent[cur];
  }
  path.reverse();
  return path;
}
