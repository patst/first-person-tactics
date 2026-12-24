import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  clearLine,
  createMission,
  makeEnemy,
  NO_INPUT,
  stepSim,
  type SimState,
  type World,
} from '../core';
import { pickCover, simpleBrain } from './brain';
import { findPath } from './nav';
import { canSee } from './perception';

const open: World = { bounds: { min: { x: -20, z: -20 }, max: { x: 20, z: 20 } }, obstacles: [] };
const wall = { min: { x: -4, z: -0.2 }, max: { x: 4, z: 0.2 }, height: 2.4 };
const crate = { min: { x: -0.6, z: -0.6 }, max: { x: 0.6, z: 0.6 }, height: 1 };

/** A state with one enemy at (0, −10) facing north (away from +z) and the player at (0, 0). */
function setup(world: World, yaw = Math.PI): SimState {
  const s = createMission('range', 3);
  const e = { ...makeEnemy('e1', [{ x: 0, z: -10 }], yaw) };
  return {
    ...s,
    world,
    enemies: { e1: e },
    enemyOrder: ['e1'],
    player: { ...s.player, pos: { x: 0, z: 0 } },
  };
}
const tick = (s: SimState, n: number) => {
  const events = [];
  for (let i = 0; i < n; i++) {
    s = stepSim(s, NO_INPUT, simpleBrain);
    events.push(...s.events);
  }
  return { s, events };
};
const seconds = (t: number) => Math.round(t / BALANCE.tickSeconds);

describe('perception (GDD §4b)', () => {
  it('sees in its view cone, not behind its back or through walls', () => {
    const facing = setup(open); // yaw π looks towards +z, at the player
    expect(canSee(facing.world, facing.enemies.e1!, facing.player)).toBe(true);
    const away = setup(open, 0);
    expect(canSee(away.world, away.enemies.e1!, away.player)).toBe(false);
    const walled = setup({
      ...open,
      obstacles: [{ ...wall, min: { x: -4, z: -5.2 }, max: { x: 4, z: -4.8 } }],
    });
    expect(canSee(walled.world, walled.enemies.e1!, walled.player)).toBe(false);
  });

  it('a seen player is spotted after a while, faster up close', () => {
    const { s, events } = tick(setup(open), seconds(3));
    expect(s.enemies.e1!.mind.mode).toBe('fight');
    expect(events).toContainEqual({ type: 'spotted', enemyId: 'e1' });
  });

  it('hearing a shot sends an enemy that faces away to search there', () => {
    const s = setup(open, 0);
    const shot = { ...s, noises: [{ at: { x: 0, z: 0 }, radius: 60, kind: 'shot' as const }] };
    const intent = simpleBrain(shot, shot.enemies.e1!, BALANCE.tickSeconds);
    expect(intent.mind.mode).toBe('search');
    expect(intent.mind.lastKnown).toEqual({ x: 0, z: 0 });
  });

  it('footsteps out of earshot are not heard', () => {
    const s = setup(open, 0);
    const steps = { ...s, noises: [{ at: { x: 0, z: 0 }, radius: 4, kind: 'steps' as const }] };
    expect(simpleBrain(steps, steps.enemies.e1!, BALANCE.tickSeconds).mind.mode).toBe('patrol');
  });
});

describe('path finding', () => {
  it('goes around a wall instead of through it', () => {
    const world = { ...open, obstacles: [wall] };
    const path = findPath(world, { x: 0, z: -5 }, { x: 0, z: 5 });
    expect(path.length).toBeGreaterThan(1);
    expect(path[path.length - 1]).toEqual({ x: 0, z: 5 });
    let from = { x: 0, z: -5 };
    for (const p of path) {
      expect(clearLine(world, { ...from, y: 0.5 }, { ...p, y: 0.5 })).toBe(true);
      from = p;
    }
  });

  it('is a single straight leg in the open', () => {
    expect(findPath(open, { x: 0, z: 0 }, { x: 8, z: 3 })).toEqual([{ x: 8, z: 3 }]);
  });
});

describe('fighting (GDD §4b)', () => {
  it('picks a spot behind a crate between it and the player', () => {
    const s = setup({
      ...open,
      obstacles: [{ ...crate, min: { x: -0.6, z: -6.6 }, max: { x: 0.6, z: -5.4 } }],
    });
    const spot = pickCover(s, s.enemies.e1!);
    expect(spot).not.toBeNull();
    expect(spot!.z).toBeLessThan(-6.6); // on the far side from the player
  });

  it('spotting the player starts combat; in its turn it shoots (GDD §3.2)', () => {
    const { s, events } = tick(setup(open), seconds(3));
    expect(events).toContainEqual({ type: 'combatStarted' });
    expect(s.clock.combat?.phase).toBe('player');
    // The player passes; the enemy gets its slot and fires once.
    let x = stepSim(s, { ...NO_INPUT, endTurn: true }, simpleBrain);
    const shots = [];
    for (let i = 0; i < seconds(3) && x.clock.combat?.phase !== 'player'; i++) {
      x = stepSim(x, NO_INPUT, simpleBrain);
      shots.push(...x.events.filter((e) => e.type === 'shot'));
    }
    expect(shots).toHaveLength(1);
    expect(shots[0]).toMatchObject({ shooterId: 'e1', targetId: 'player' });
    expect(x.clock.combat).toMatchObject({ phase: 'player', turn: 2 });
  });

  it('a patrol walks its route', () => {
    const s0 = createMission('yard', 1);
    const start = s0.enemies.e1!.pos;
    const { s } = tick(s0, seconds(4)); // it first stops 2 s at its start point
    expect(s.enemies.e1!.pos).not.toEqual(start);
    expect(s.enemies.e1!.mind.mode).toBe('patrol');
  });
});

describe('whole mission', () => {
  it('runs deterministically with the AI', () => {
    const play = () => tick(createMission('yard', 9), 600).s;
    expect(play()).toEqual(play());
  });
});

describe('under fire', () => {
  it('an enemy shot at from behind turns and fights back', () => {
    let s = setup(open, 0); // facing away from the player
    s = stepSim(
      s,
      { ...NO_INPUT, fire: { targetId: 'e1', aimed: true, part: 'legs' } },
      simpleBrain,
    );
    // The aimed shot used the whole turn; in the enemy turn it knows it is under fire.
    expect(s.clock.combat?.phase).toBe('enemy');
    const { s: after } = tick(s, 1);
    expect(after.enemies.e1!.mind.mode).toBe('fight');
  });
});
