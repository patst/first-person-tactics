import { BALANCE } from './balance';
import type { Box, Fighter, Stance, Vec2, World } from './types';

/** A point in 3D: ground x/z plus height y (metres). */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Does the segment a→b pass through the box (from the ground to its height)?
 * Slab test; touching the very ends doesn't count, so a fighter standing against a box
 * can still see past its edge.
 */
export function segmentHitsBox(a: Vec3, b: Vec3, box: Box): boolean {
  let t0 = 0;
  let t1 = 1;
  const axes: [number, number, number, number][] = [
    [a.x, b.x - a.x, box.min.x, box.max.x],
    [a.y, b.y - a.y, 0, box.height],
    [a.z, b.z - a.z, box.min.z, box.max.z],
  ];
  for (const [p, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (p <= lo || p >= hi) return false;
      continue;
    }
    let ta = (lo - p) / d;
    let tb = (hi - p) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 >= t1) return false;
  }
  return t1 > 1e-6 && t0 < 1 - 1e-6;
}

export function clearLine(world: World, a: Vec3, b: Vec3): boolean {
  return !world.obstacles.some((box) => segmentHitsBox(a, b, box));
}

export function eyeOf(f: Pick<Fighter, 'pos' | 'stance'>): Vec3 {
  const h = f.stance === 'crouch' ? BALANCE.move.eyeCrouch : BALANCE.move.eyeStand;
  return { x: f.pos.x, y: h, z: f.pos.z };
}

export function bodyPoint(pos: Vec2, stance: Stance, part: 'head' | 'torso' | 'legs'): Vec3 {
  return { x: pos.x, y: BALANCE.bodyHeights[stance][part], z: pos.z };
}

export type CoverLevel = 'none' | 'half' | 'full' | 'hidden';

/**
 * GDD §4.3: physical cover. From the viewer's eyes, count how many of the target's legs,
 * torso and head are blocked: none → no cover, one → half, two → full, all three → hidden
 * (no line of sight).
 */
export function coverOf(
  world: World,
  viewer: Pick<Fighter, 'pos' | 'stance'>,
  target: Pick<Fighter, 'pos' | 'stance'>,
): CoverLevel {
  const eye = eyeOf(viewer);
  let blocked = 0;
  for (const part of ['legs', 'torso', 'head'] as const) {
    if (!clearLine(world, eye, bodyPoint(target.pos, target.stance, part))) blocked++;
  }
  return (['none', 'half', 'full', 'hidden'] as const)[blocked]!;
}

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Heading that looks from `from` to `to` (0 = towards −z). */
export function yawTo(from: Vec2, to: Vec2): number {
  return Math.atan2(-(to.x - from.x), -(to.z - from.z));
}

/** Smallest signed difference between two angles. */
export function angleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}
