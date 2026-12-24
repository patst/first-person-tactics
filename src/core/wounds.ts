import { BALANCE } from './balance';
import type { BodyPart, Fighter } from './types';

/** GDD §4.4: a hit takes HP, marks the body part and opens bleeding wounds. */
export function applyHit<F extends Fighter>(
  f: F,
  part: BodyPart,
  damage: number,
  crit: boolean,
  now: number,
): F {
  const w = BALANCE.wounds;
  const hp = Math.max(0, f.hp - damage);
  const bleeding = Math.min(
    w.maxBleeding,
    f.wounds.bleeding + (crit ? w.bleedPerCrit : w.bleedPerHit),
  );
  return {
    ...f,
    hp,
    downed: hp <= 0,
    action: hp <= 0 ? null : f.action,
    wounds: { ...f.wounds, [part]: f.wounds[part] + 1, bleeding },
    // A fresh wound starts its own bleeding clock if none was running.
    nextBleedAt: f.wounds.bleeding > 0 ? f.nextBleedAt : now + w.bleedInterval,
  };
}

/** GDD §4.4: each bleeding wound costs HP every interval of world time. */
export function bleed<F extends Fighter>(f: F, now: number): { fighter: F; lost: number } {
  if (now < f.nextBleedAt) return { fighter: f, lost: 0 };
  return bleedOnce(f, now);
}

/** One round of bleeding, whatever the time (combat, GDD §3.2). */
export function bleedOnce<F extends Fighter>(f: F, now: number): { fighter: F; lost: number } {
  if (f.downed || f.wounds.bleeding === 0) return { fighter: f, lost: 0 };
  const w = BALANCE.wounds;
  const lost = Math.min(f.hp, f.wounds.bleeding * w.bleedHp);
  const hp = f.hp - lost;
  return {
    fighter: {
      ...f,
      hp,
      downed: hp <= 0,
      action: hp <= 0 ? null : f.action,
      nextBleedAt: now + w.bleedInterval,
    },
    lost,
  };
}

/** GDD §4.4: leg wounds slow you down. */
export function legSpeedFactor(f: Pick<Fighter, 'wounds'>): number {
  const w = BALANCE.wounds;
  return 1 - Math.min(w.maxLegSlow, f.wounds.legs * w.legSlow);
}

export function bandaged<F extends Fighter>(f: F): F {
  return { ...f, bandages: f.bandages - 1, wounds: { ...f.wounds, bleeding: 0 } };
}

export function noWounds() {
  return { head: 0, torso: 0, arms: 0, legs: 0, bleeding: 0 };
}
