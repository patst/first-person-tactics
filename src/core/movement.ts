import { BALANCE } from './balance';
import type { Box, PlayerState, TickInput, Vec2, World } from './types';

/** Longest movement between two collision checks (metres); thinner than any wall. */
const MAX_STEP_M = 0.1;

/** GDD §4.1: speed for the stance and the run key, metres per second. */
export function moveSpeed(player: PlayerState, run: boolean): number {
  if (player.stance === 'crouch') return BALANCE.move.crouch;
  return run ? BALANCE.move.run : BALANCE.move.walk;
}

/** Applies looking: yaw wraps to −π..π, pitch is clamped (GDD §4.1). */
export function look(player: PlayerState, dYaw: number, dPitch: number): PlayerState {
  let yaw = player.yaw + dYaw;
  yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const max = BALANCE.move.maxPitch;
  const pitch = Math.min(max, Math.max(-max, player.pitch + dPitch));
  return { ...player, yaw, pitch };
}

/**
 * Moves the player for one step (GDD §4.1). Input is relative to the heading; diagonal input
 * is not faster. Obstacles and the world bounds push the player's circle out, so they slide
 * along walls instead of sticking.
 * @returns the new player and the fraction 0..1 of run speed actually used (for focus, §3.2).
 */
export function walk(
  player: PlayerState,
  input: Pick<TickInput, 'forward' | 'strafe' | 'run'>,
  dt: number,
  world: World,
): { player: PlayerState; activity: number } {
  let f = input.forward;
  let s = input.strafe;
  const len = Math.hypot(f, s);
  if (len > 1) {
    f /= len;
    s /= len;
  }
  const speed = moveSpeed(player, input.run);
  // Heading 0 looks to −z; right of it is +x.
  const sin = Math.sin(player.yaw);
  const cos = Math.cos(player.yaw);
  const dx = (-sin * f + cos * s) * speed * dt;
  const dz = (-cos * f - sin * s) * speed * dt;
  // Sub-steps of at most MAX_STEP_M, so a fast or long step can't pass through a thin wall.
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / MAX_STEP_M));
  let pos = player.pos;
  for (let i = 0; i < steps; i++) {
    pos = resolveCollisions(
      { x: pos.x + dx / steps, z: pos.z + dz / steps },
      BALANCE.move.radius,
      world,
    );
  }
  const moved = Math.hypot(pos.x - player.pos.x, pos.z - player.pos.z);
  const activity = dt > 0 ? Math.min(1, moved / (BALANCE.move.run * dt)) : 0;
  return { player: { ...player, pos }, activity };
}

/** Pushes a circle out of every obstacle and back inside the bounds. */
export function resolveCollisions(p: Vec2, radius: number, world: World): Vec2 {
  let { x, z } = p;
  for (let pass = 0; pass < 2; pass++) {
    for (const box of world.obstacles) ({ x, z } = pushOut({ x, z }, radius, box));
  }
  const b = world.bounds;
  x = Math.min(b.max.x - radius, Math.max(b.min.x + radius, x));
  z = Math.min(b.max.z - radius, Math.max(b.min.z + radius, z));
  return { x, z };
}

function pushOut(p: Vec2, r: number, box: Box): Vec2 {
  const cx = Math.min(box.max.x, Math.max(box.min.x, p.x));
  const cz = Math.min(box.max.z, Math.max(box.min.z, p.z));
  const dx = p.x - cx;
  const dz = p.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return p;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    return { x: cx + (dx / d) * r, z: cz + (dz / d) * r };
  }
  // The centre is inside the box: leave by the nearest side.
  const exits = [
    { d: p.x - box.min.x, x: box.min.x - r, z: p.z },
    { d: box.max.x - p.x, x: box.max.x + r, z: p.z },
    { d: p.z - box.min.z, x: p.x, z: box.min.z - r },
    { d: box.max.z - p.z, x: p.x, z: box.max.z + r },
  ];
  exits.sort((a, b) => a.d - b.d);
  return { x: exits[0]!.x, z: exits[0]!.z };
}
