import { describe, expect, it } from 'vitest';
import { clearLine, coverOf, segmentHitsBox, yawTo } from './sight';
import type { World } from './types';

const crate = { min: { x: -1, z: -0.5 }, max: { x: 1, z: 0.5 }, height: 1 };
const wall = { min: { x: -1, z: -0.2 }, max: { x: 1, z: 0.2 }, height: 2.4 };
const world = (box: typeof crate): World => ({
  bounds: { min: { x: -20, z: -20 }, max: { x: 20, z: 20 } },
  obstacles: [box],
});
const at = (x: number, z: number, stance: 'stand' | 'crouch' = 'stand') => ({
  pos: { x, z },
  stance,
});

describe('line of sight and cover (GDD §4.3)', () => {
  it('a segment through a box is blocked, one above or beside it is not', () => {
    expect(segmentHitsBox({ x: 0, y: 0.5, z: -5 }, { x: 0, y: 0.5, z: 5 }, crate)).toBe(true);
    expect(segmentHitsBox({ x: 0, y: 1.5, z: -5 }, { x: 0, y: 1.5, z: 5 }, crate)).toBe(false);
    expect(segmentHitsBox({ x: 3, y: 0.5, z: -5 }, { x: 3, y: 0.5, z: 5 }, crate)).toBe(false);
    // Ends before the box.
    expect(segmentHitsBox({ x: 0, y: 0.5, z: -5 }, { x: 0, y: 0.5, z: -2 }, crate)).toBe(false);
  });

  it('a crate gives half cover to a standing target, full when crouched', () => {
    const w = world(crate);
    expect(coverOf(w, at(0, -10), at(0, 1))).toBe('half'); // legs hidden
    expect(coverOf(w, at(0, -10), at(0, 1, 'crouch'))).toBe('full'); // head still visible
    expect(coverOf(w, at(10, 1), at(0, 1))).toBe('none'); // seen from the side, the crate is not in the way
  });

  it('a wall hides the target completely', () => {
    expect(coverOf(world(wall), at(0, -10), at(0, 1))).toBe('hidden');
    expect(clearLine(world(wall), { x: 0, y: 1.6, z: -5 }, { x: 0, y: 1.6, z: 5 })).toBe(false);
  });

  it('yawTo matches the movement heading convention', () => {
    expect(yawTo({ x: 0, z: 0 }, { x: 0, z: -5 })).toBeCloseTo(0);
    expect(yawTo({ x: 0, z: 0 }, { x: 5, z: 0 })).toBeCloseTo(-Math.PI / 2);
  });
});
