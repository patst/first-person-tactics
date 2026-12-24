import type { Vec2, World } from '../core';
import { AI } from './balance';

/**
 * Path finding for enemies (GDD §4b): A* on a fine grid over the world, then shortened by
 * skipping waypoints that a straight line can reach. M1 uses a grid; a navigation mesh can
 * replace it when levels get bigger (docs/milestones).
 */
interface NavGrid {
  cols: number;
  rows: number;
  originX: number;
  originZ: number;
  blocked: Uint8Array;
}

const grids = new WeakMap<World, NavGrid>();

function gridFor(world: World): NavGrid {
  const cached = grids.get(world);
  if (cached) return cached;
  const c = AI.nav.cell;
  const { min, max } = world.bounds;
  const cols = Math.ceil((max.x - min.x) / c);
  const rows = Math.ceil((max.z - min.z) / c);
  const blocked = new Uint8Array(cols * rows);
  const r = AI.nav.clearance;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = min.x + (i + 0.5) * c;
      const z = min.z + (j + 0.5) * c;
      const edge = x < min.x + r || x > max.x - r || z < min.z + r || z > max.z - r;
      const inBox = world.obstacles.some(
        (b) => x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r,
      );
      if (edge || inBox) blocked[j * cols + i] = 1;
    }
  }
  const grid = { cols, rows, originX: min.x, originZ: min.z, blocked };
  grids.set(world, grid);
  return grid;
}

function cellOf(g: NavGrid, p: Vec2): [number, number] {
  const c = AI.nav.cell;
  return [
    Math.min(g.cols - 1, Math.max(0, Math.floor((p.x - g.originX) / c))),
    Math.min(g.rows - 1, Math.max(0, Math.floor((p.z - g.originZ) / c))),
  ];
}

function centre(g: NavGrid, i: number, j: number): Vec2 {
  const c = AI.nav.cell;
  return { x: g.originX + (i + 0.5) * c, z: g.originZ + (j + 0.5) * c };
}

export function isWalkable(world: World, p: Vec2): boolean {
  const g = gridFor(world);
  const [i, j] = cellOf(g, p);
  return g.blocked[j * g.cols + i] === 0;
}

/** Nearest free cell to a blocked one (spiral search), so goals next to walls still work. */
function nearestFree(g: NavGrid, i: number, j: number): [number, number] | null {
  if (!g.blocked[j * g.cols + i]) return [i, j];
  for (let r = 1; r < 8; r++) {
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const a = i + di;
        const b = j + dj;
        if (a >= 0 && b >= 0 && a < g.cols && b < g.rows && !g.blocked[b * g.cols + a])
          return [a, b];
      }
    }
  }
  return null;
}

/** Waypoints from `from` to `to` (excluding the start); empty if unreachable or already there. */
export function findPath(world: World, from: Vec2, to: Vec2): Vec2[] {
  const g = gridFor(world);
  const start = nearestFree(g, ...cellOf(g, from));
  const goal = nearestFree(g, ...cellOf(g, to));
  if (!start || !goal) return [];
  const idx = (i: number, j: number) => j * g.cols + i;
  const startI = idx(...start);
  const goalI = idx(...goal);
  if (startI === goalI) return [{ ...to }];
  const n = g.cols * g.rows;
  const cost = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const open = new MinHeap();
  cost[startI] = 0;
  const h = (k: number) => {
    const dx = Math.abs((k % g.cols) - goal[0]);
    const dz = Math.abs(Math.floor(k / g.cols) - goal[1]);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  open.push(startI, h(startI));
  while (open.size > 0) {
    const cur = open.pop();
    if (cur === goalI) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const ci = cur % g.cols;
    const cj = Math.floor(cur / g.cols);
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= g.cols || nj >= g.rows) continue;
        const k = idx(ni, nj);
        if (g.blocked[k] || closed[k]) continue;
        // No cutting corners past a blocked cell.
        if (di && dj && (g.blocked[idx(ci + di, cj)] || g.blocked[idx(ci, cj + dj)])) continue;
        const c = cost[cur]! + (di && dj ? Math.SQRT2 : 1);
        if (c < cost[k]!) {
          cost[k] = c;
          prev[k] = cur;
          open.push(k, c + h(k));
        }
      }
    }
  }
  if (prev[goalI] === -1) return [];
  const cells: number[] = [];
  for (let k = goalI; k !== startI; k = prev[k]!) cells.push(k);
  cells.reverse();
  const points = cells.map((k) => centre(g, k % g.cols, Math.floor(k / g.cols)));
  points[points.length - 1] = { ...to };
  return shorten(g, from, points);
}

/** Drops waypoints that can be reached in a straight line from the last kept one. */
function shorten(g: NavGrid, from: Vec2, points: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  let anchor = from;
  let i = 0;
  while (i < points.length) {
    let j = points.length - 1;
    while (j > i && !straight(g, anchor, points[j]!)) j--;
    out.push(points[j]!);
    anchor = points[j]!;
    i = j + 1;
  }
  return out;
}

function straight(g: NavGrid, a: Vec2, b: Vec2): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (AI.nav.cell / 2));
  for (let s = 1; s < steps; s++) {
    const p = { x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps };
    const [i, j] = cellOf(g, p);
    if (g.blocked[j * g.cols + i]) return false;
  }
  return true;
}

/** Binary min-heap of node indices by priority. */
class MinHeap {
  private readonly items: number[] = [];
  private readonly prio: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, priority: number): void {
    this.items.push(item);
    this.prio.push(priority);
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.prio[parent]! <= this.prio[i]!) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): number {
    const top = this.items[0]!;
    const lastItem = this.items.pop()!;
    const lastPrio = this.prio.pop()!;
    if (this.items.length > 0) {
      this.items[0] = lastItem;
      this.prio[0] = lastPrio;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.items.length && this.prio[l]! < this.prio[m]!) m = l;
        if (r < this.items.length && this.prio[r]! < this.prio[m]!) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    [this.items[a], this.items[b]] = [this.items[b]!, this.items[a]!];
    [this.prio[a], this.prio[b]] = [this.prio[b]!, this.prio[a]!];
  }
}
