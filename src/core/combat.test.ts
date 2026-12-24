import { describe, expect, it } from 'vitest';
import { BALANCE } from './balance';
import { resolveShot, shotPreview, snapPart } from './combat';
import { createRng } from './rng';
import { makeFighter } from './scenario';
import type { World } from './types';

const open: World = { bounds: { min: { x: -50, z: -50 }, max: { x: 50, z: 50 } }, obstacles: [] };
const shooter = makeFighter('p', { x: 0, z: 10 }, 'carbine', 60);
const target = makeFighter('e', { x: 0, z: 0 }, 'rifle', 40);
const sum = (terms: { value: number }[]) => terms.reduce((s, t) => s + t.value, 0);

describe('hit chance (GDD §4.3, old combat.md C1)', () => {
  it('adds base, marksmanship and weapon; aimed adds a bonus and the part modifier', () => {
    const snap = shotPreview(open, shooter, target, { aimed: false, part: 'torso' });
    expect(snap.chance).toBe(30 + 30 + 10);
    const head = shotPreview(open, shooter, target, { aimed: true, part: 'head' });
    expect(head.chance).toBe(70 + 30 - 25);
    expect(sum(head.terms)).toBe(75);
  });

  it('cover, crouching, moving, range and arm wounds lower it; it is clamped', () => {
    const crate = { min: { x: -1, z: 0.5 }, max: { x: 1, z: 1.5 }, height: 1 };
    const covered = shotPreview({ ...open, obstacles: [crate] }, shooter, target, {
      aimed: false,
      part: 'torso',
    });
    expect(covered.cover).toBe('half');
    expect(covered.chance).toBe(70 - 20);
    const ducked = shotPreview(
      open,
      shooter,
      { ...target, stance: 'crouch' },
      { aimed: false, part: 'torso' },
    );
    expect(ducked.chance).toBe(60);
    const shaky = { ...shooter, moving: true, wounds: { ...shooter.wounds, arms: 3 } };
    expect(shotPreview(open, shaky, target, { aimed: false, part: 'torso' }).chance).toBe(
      70 - 15 - 30,
    );
    const far = { ...target, pos: { x: 0, z: -35 } }; // 45 m: 20 m beyond effective range
    expect(shotPreview(open, shooter, far, { aimed: false, part: 'torso' }).chance).toBe(70 - 40);
    const hopeless = { ...shaky, marksmanship: 0 };
    expect(shotPreview(open, hopeless, far, { aimed: false, part: 'torso' }).chance).toBe(
      BALANCE.hit.min,
    );
  });

  it('blocks shots without line of sight, out of range or at a downed target', () => {
    const wall = { min: { x: -2, z: 4 }, max: { x: 2, z: 5 }, height: 2.4 };
    expect(
      shotPreview({ ...open, obstacles: [wall] }, shooter, target, { aimed: false, part: 'torso' })
        .blocked,
    ).toBe('noLineOfSight');
    const far = { ...target, pos: { x: 0, z: -80 } };
    expect(shotPreview(open, shooter, far, { aimed: false, part: 'torso' }).blocked).toBe(
      'outOfRange',
    );
    expect(
      shotPreview(open, shooter, { ...target, downed: true }, { aimed: false, part: 'torso' })
        .blocked,
    ).toBe('downed');
  });
});

describe('resolving a shot', () => {
  it('is deterministic and advances the RNG', () => {
    const a = resolveShot(open, shooter, target, { aimed: true, part: 'torso' }, createRng(5));
    const b = resolveShot(open, shooter, target, { aimed: true, part: 'torso' }, createRng(5));
    expect(a).toEqual(b);
    expect(a.rng).not.toEqual(createRng(5));
  });

  it('hits about as often as the chance says, aimed shots hit the chosen part', () => {
    let rng = createRng(1);
    let hits = 0;
    const parts = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const r = resolveShot(open, shooter, target, { aimed: true, part: 'legs' }, rng);
      rng = r.rng;
      if (r.hit) {
        hits++;
        parts.add(r.part!);
        const [min, max] = BALANCE.weapons.carbine.damage;
        expect(r.damage).toBeGreaterThanOrEqual(Math.round(min * 0.75));
        expect(r.damage).toBeLessThanOrEqual(Math.round(max * 0.75 * 1.5));
      }
    }
    expect(hits / 2000).toBeGreaterThan(0.85); // 90 %
    expect([...parts]).toEqual(['legs']);
  });

  it('snap shots spread over the parts by weight', () => {
    expect(snapPart(0)).toBe('torso');
    expect(snapPart(59)).toBe('torso');
    expect(snapPart(60)).toBe('legs');
    expect(snapPart(80)).toBe('arms');
    expect(snapPart(99)).toBe('head');
  });
});
