import { describe, expect, it } from 'vitest';
import { BALANCE } from './balance';
import { look, resolveCollisions, walk } from './movement';
import type { PlayerState, World } from './types';
import { noWounds } from './wounds';

const open: World = { bounds: { min: { x: -10, z: -10 }, max: { x: 10, z: 10 } }, obstacles: [] };
const player = {
  pos: { x: 0, z: 0 },
  yaw: 0,
  pitch: 0,
  stance: 'stand' as const,
  wounds: noWounds(),
};

describe('movement (GDD §4.1)', () => {
  it('forward at heading 0 walks towards −z at walking speed', () => {
    const { player: p, activity } = walk(player, { forward: 1, strafe: 0, run: false }, 1, open);
    expect(p.pos.x).toBeCloseTo(0);
    expect(p.pos.z).toBeCloseTo(-BALANCE.move.walk);
    expect(activity).toBeCloseTo(BALANCE.move.walk / BALANCE.move.run);
  });

  it('strafing right at heading 0 walks towards +x; diagonals are not faster', () => {
    expect(walk(player, { forward: 0, strafe: 1, run: false }, 1, open).player.pos.x).toBeCloseTo(
      BALANCE.move.walk,
    );
    const d = walk(player, { forward: 1, strafe: 1, run: true }, 1, open).player.pos;
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(BALANCE.move.run);
  });

  it('crouching is slow, running is fast', () => {
    const crouched = { ...player, stance: 'crouch' as const };
    expect(walk(crouched, { forward: 1, strafe: 0, run: true }, 1, open).player.pos.z).toBeCloseTo(
      -BALANCE.move.crouch,
    );
    expect(walk(player, { forward: 1, strafe: 0, run: true }, 1, open).activity).toBe(1);
  });

  it('a wall stops the player at their radius and they slide along it', () => {
    const wall: World = {
      ...open,
      obstacles: [{ min: { x: -5, z: -2 }, max: { x: 5, z: -1 }, height: 2 }],
    };
    const diagonal = { ...player, yaw: -Math.PI / 4 }; // forward = towards +x, −z
    const { player: p, activity } = walk(diagonal, { forward: 1, strafe: 0, run: true }, 1, wall);
    expect(p.pos.z).toBeCloseTo(-1 + BALANCE.move.radius);
    expect(p.pos.x).toBeGreaterThan(1); // slid along the wall
    expect(activity).toBeLessThan(1);
  });

  it('the bounds keep the player inside the world', () => {
    expect(resolveCollisions({ x: 50, z: -50 }, 0.3, open)).toEqual({ x: 9.7, z: -9.7 });
  });

  it('a centre inside a box leaves by the nearest side', () => {
    const box: World = {
      ...open,
      obstacles: [{ min: { x: 0, z: 0 }, max: { x: 4, z: 4 }, height: 1 }],
    };
    expect(resolveCollisions({ x: 3.9, z: 2 }, 0.3, box)).toEqual({ x: 4.3, z: 2 });
  });

  it('leg wounds slow the walk (GDD §4.4)', () => {
    const hurt = { ...player, wounds: { ...player.wounds, legs: 2 } };
    expect(walk(hurt, { forward: 1, strafe: 0, run: false }, 1, open).player.pos.z).toBeCloseTo(
      -BALANCE.move.walk * 0.7,
    );
  });

  it('looking wraps the heading and clamps the pitch', () => {
    const p = look(player as unknown as PlayerState, Math.PI * 1.5, 10);
    expect(p.yaw).toBeCloseTo(-Math.PI / 2);
    expect(p.pitch).toBe(BALANCE.move.maxPitch);
  });
});
