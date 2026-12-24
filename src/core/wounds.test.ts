import { describe, expect, it } from 'vitest';
import { BALANCE } from './balance';
import { makeFighter } from './scenario';
import { applyHit, bandaged, bleed, legSpeedFactor } from './wounds';

const f = makeFighter('p', { x: 0, z: 0 }, 'carbine', 60, 40);

describe('wounds (GDD §4.4)', () => {
  it('a hit takes HP, marks the part and bleeds; a crit bleeds more', () => {
    const hit = applyHit(f, 'legs', 10, false, 0);
    expect(hit.hp).toBe(30);
    expect(hit.wounds.legs).toBe(1);
    expect(hit.wounds.bleeding).toBe(1);
    expect(hit.nextBleedAt).toBe(BALANCE.wounds.bleedInterval);
    expect(applyHit(hit, 'torso', 5, true, 1).wounds.bleeding).toBe(3);
  });

  it('bleeding costs HP each interval and can down a fighter', () => {
    const hit = applyHit(applyHit(f, 'torso', 30, false, 0), 'arms', 1, false, 0); // 2 bleeding, 9 HP
    expect(bleed(hit, 1).lost).toBe(0); // not yet
    const once = bleed(hit, 3);
    expect(once.lost).toBe(2);
    expect(once.fighter.nextBleedAt).toBe(6);
    let x = once.fighter;
    for (let t = 6; !x.downed; t += 3) x = bleed(x, t).fighter;
    expect(x.hp).toBe(0);
    expect(x.downed).toBe(true);
  });

  it('a bandage stops all bleeding', () => {
    const b = bandaged(applyHit(f, 'torso', 5, true, 0));
    expect(b.wounds.bleeding).toBe(0);
    expect(b.bandages).toBe(f.bandages - 1);
    expect(bleed(b, 100).lost).toBe(0);
  });

  it('leg wounds slow, up to a limit', () => {
    expect(legSpeedFactor(f)).toBe(1);
    expect(legSpeedFactor({ wounds: { ...f.wounds, legs: 1 } })).toBeCloseTo(0.85);
    expect(legSpeedFactor({ wounds: { ...f.wounds, legs: 9 } })).toBeCloseTo(
      1 - BALANCE.wounds.maxLegSlow,
    );
  });
});
