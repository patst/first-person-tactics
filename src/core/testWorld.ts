import type { World } from './types';

/**
 * GDD §6 (M0): the grey-box test yard, 40 × 40 m, with crates and walls to move around.
 * Pure data, shared by the game and the tests.
 */
export function createTestYard(): World {
  const box = (x: number, z: number, w: number, d: number, height: number) => ({
    min: { x: x - w / 2, z: z - d / 2 },
    max: { x: x + w / 2, z: z + d / 2 },
    height,
  });
  return {
    bounds: { min: { x: -20, z: -20 }, max: { x: 20, z: 20 } },
    obstacles: [
      box(0, -6, 6, 0.4, 2.4), // wall north of the start
      box(-5, 2, 1.2, 1.2, 1.0), // crates: half cover
      box(-3.4, 2.4, 1.2, 1.2, 1.0),
      box(6, 4, 0.4, 8, 2.4), // long wall to the east
      box(-9, -10, 4, 4, 3.0), // small building
      box(10, -12, 1.2, 1.2, 1.0),
      box(-12, 9, 6, 0.4, 2.4),
    ],
  };
}
