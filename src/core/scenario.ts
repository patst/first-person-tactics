import { BALANCE } from './balance';
import { createRng } from './rng';
import { yawTo } from './sight';
import type { Enemy, Fighter, SimState, Vec2, WeaponId, World } from './types';
import { noWounds } from './wounds';

/** GDD §4c / M1: mission setups. Pure data, shared by the game and the tests. */

export function makeFighter(
  id: string,
  pos: Vec2,
  weapon: WeaponId,
  marksmanship: number,
  hp: number = BALANCE.enemy.hp,
): Fighter {
  return {
    id,
    pos: { ...pos },
    yaw: 0,
    stance: 'stand',
    hp,
    maxHp: hp,
    marksmanship,
    weapon,
    ammo: BALANCE.weapons[weapon].magazine,
    spareMags: BALANCE.enemy.spareMags,
    bandages: BALANCE.enemy.bandages,
    wounds: noWounds(),
    nextBleedAt: 0,
    action: null,
    downed: false,
    moving: false,
  };
}

export function makeEnemy(id: string, patrol: Vec2[], yaw?: number): Enemy {
  const start = patrol[0]!;
  const next = patrol[1];
  return {
    ...makeFighter(id, start, 'rifle', BALANCE.enemy.marksmanship),
    yaw: yaw ?? (next ? yawTo(start, next) : 0),
    patrol: patrol.map((p) => ({ ...p })),
    hasShot: false,
    mind: {
      mode: 'patrol',
      awareness: 0,
      lastKnown: null,
      waitUntil: 0,
      patrolIndex: 0,
      path: [],
      coverSpot: null,
      rethinkAt: 0,
      nextShotAt: 0,
    },
  };
}

function box(x: number, z: number, w: number, d: number, height: number) {
  return { min: { x: x - w / 2, z: z - d / 2 }, max: { x: x + w / 2, z: z + d / 2 }, height };
}

/** The grey-box test yard, 40 × 40 m: walls (2.4 m) hide, crates (1 m) give cover. */
export function createTestYard(): World {
  return {
    bounds: { min: { x: -20, z: -20 }, max: { x: 20, z: 20 } },
    obstacles: [
      box(0, -6, 6, 0.4, 2.4),
      box(-5, 2, 1.2, 1.2, 1.0),
      box(-3.4, 2.4, 1.2, 1.2, 1.0),
      box(6, 4, 0.4, 8, 2.4),
      box(-9, -10, 4, 4, 3.0), // the building with the intel
      box(10, -12, 1.2, 1.2, 1.0),
      box(-12, 9, 6, 0.4, 2.4),
      box(-9, -5.4, 1.2, 1.2, 1.0),
      box(3, -8.6, 1.2, 1.2, 1.0),
      box(-2, -12, 1.2, 1.2, 1.0),
      box(12, 0, 1.2, 1.2, 1.0),
      box(-14, -2, 1.2, 1.2, 1.0),
      box(1.5, 10, 1.2, 1.2, 1.0),
      box(8, 12, 1.2, 1.2, 1.0),
      box(14, -6, 2.4, 6, 2.6), // a container
    ],
  };
}

export type MissionName = 'yard' | 'range';

/**
 * - yard: reach the intel at the building in the north-west and get back to the start (GDD §4c).
 * - range: one unaware enemy 10 m ahead, for quick checks and tests.
 */
export function createMission(name: MissionName, seed: number): SimState {
  const world = createTestYard();
  const playerStart = name === 'range' ? { x: 0, z: 8 } : { x: 0, z: 16 };
  const enemies: Enemy[] =
    name === 'range'
      ? [makeEnemy('e1', [{ x: 0, z: -2 }], 0)]
      : [
          makeEnemy('e1', [
            { x: -12, z: -4 },
            { x: -4, z: -4 },
            { x: -4, z: -14 },
          ]),
          makeEnemy('e2', [{ x: 3, z: -11 }], Math.PI),
          makeEnemy('e3', [
            { x: 10, z: 10 },
            { x: 10, z: -8 },
          ]),
        ];
  const p = BALANCE.player;
  return {
    tick: 0,
    rng: createRng(seed),
    world,
    player: {
      ...makeFighter('player', playerStart, 'carbine', p.marksmanship, p.hp),
      spareMags: p.spareMags,
      bandages: p.bandages,
      pitch: 0,
    },
    enemies: Object.fromEntries(enemies.map((e) => [e.id, e])),
    enemyOrder: enemies.map((e) => e.id),
    clock: { worldTime: 0, focus: { active: false, meter: BALANCE.focus.max } },
    mission: {
      name,
      objective: name === 'range' ? { x: 0, z: -16 } : { x: -9, z: -7.3 },
      extraction: { min: { x: -4, z: 13 }, max: { x: 4, z: 20 } },
      hasIntel: false,
      status: 'playing',
    },
    noises: [],
    events: [],
  };
}
