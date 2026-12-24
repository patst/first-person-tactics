import {
  angleDiff,
  coverOf,
  distance,
  yawTo,
  type Enemy,
  type PlayerState,
  type World,
} from '../core';
import { AI } from './balance';

/** GDD §4b: can this enemy see the player now? A cone of sight and a clear line to any body part. */
export function canSee(world: World, e: Enemy, p: PlayerState): boolean {
  if (p.downed) return false;
  const d = distance(e.pos, p.pos);
  if (d > AI.sight.range) return false;
  if (d > AI.sight.feel && Math.abs(angleDiff(yawTo(e.pos, p.pos), e.yaw)) > AI.sight.halfAngle)
    return false;
  return coverOf(world, e, p) !== 'hidden';
}

/** Awareness gained per second while the player is seen (GDD §4b). */
export function awarenessRate(world: World, e: Enemy, p: PlayerState): number {
  const a = AI.awareness;
  const d = distance(e.pos, p.pos);
  if (d < a.instant) return Infinity;
  let rate = a.base * Math.max(0, 1 - d / AI.sight.range) + a.floor;
  if (p.stance === 'crouch') rate *= a.crouched;
  const cover = coverOf(world, e, p);
  if (cover === 'half') rate *= a.halfCover;
  if (cover === 'full') rate *= a.fullCover;
  return rate;
}
