import { BALANCE } from './balance';
import { nextFloat, nextInt } from './rng';
import { coverOf, distance, type CoverLevel } from './sight';
import type { BodyPart, Fighter, RngState, World } from './types';

/**
 * GDD §4.3: shooting rolls against a hit chance, ported from round-based-game combat.md C1–C5.
 * Pure: the preview draws nothing; `resolveShot` takes the RNG and returns the next one.
 */
export interface ChanceTerm {
  label: string;
  value: number;
}

export type ShotBlock = 'downed' | 'outOfRange' | 'noLineOfSight';

export interface ShotPreview {
  blocked: ShotBlock | null;
  distance: number;
  cover: CoverLevel;
  /** Percent, clamped 5..95. */
  chance: number;
  terms: ChanceTerm[];
}

export interface ShotOptions {
  aimed: boolean;
  /** Used for aimed shots; snap shots pick a random part. */
  part: BodyPart;
}

export function weaponOf(f: Pick<Fighter, 'weapon'>) {
  return BALANCE.weapons[f.weapon];
}

function clamp(v: number): number {
  return Math.max(BALANCE.hit.min, Math.min(BALANCE.hit.max, Math.round(v)));
}

export function shotPreview(
  world: World,
  shooter: Fighter,
  target: Fighter,
  options: ShotOptions,
): ShotPreview {
  const h = BALANCE.hit;
  const weapon = weaponOf(shooter);
  const d = distance(shooter.pos, target.pos);
  const cover = coverOf(world, shooter, target);
  const terms: ChanceTerm[] = [
    { label: 'Base', value: h.base },
    { label: 'Marksmanship', value: shooter.marksmanship * h.marksmanshipFactor },
    { label: weapon.name, value: weapon.accuracy },
  ];
  if (options.aimed) {
    terms.push({ label: 'Aimed', value: h.aimedBonus });
    const part = h.parts[options.part].hit;
    if (part !== 0) terms.push({ label: capitalize(options.part), value: part });
  }
  const beyond = d - weapon.effectiveRange;
  if (beyond > 0)
    terms.push({ label: 'Range', value: -Math.round(beyond * h.rangePenaltyPerMetre) });
  if (cover === 'half') terms.push({ label: 'Half cover', value: -h.halfCover });
  if (cover === 'full') terms.push({ label: 'Full cover', value: -h.fullCover });
  if (target.stance === 'crouch') terms.push({ label: 'Crouched', value: -h.crouchedTarget });
  if (shooter.moving) terms.push({ label: 'Moving', value: -h.movingShooter });
  const arms = Math.min(shooter.wounds.arms, h.maxArmWounds);
  if (arms > 0) terms.push({ label: 'Arm wound', value: -arms * h.armWound });

  let blocked: ShotBlock | null = null;
  if (target.downed) blocked = 'downed';
  else if (d > weapon.maxRange) blocked = 'outOfRange';
  else if (cover === 'hidden') blocked = 'noLineOfSight';
  const chance = clamp(terms.reduce((sum, t) => sum + t.value, 0));
  return { blocked, distance: d, cover, chance, terms };
}

function capitalize(s: string): string {
  return s[0]!.toUpperCase() + s.slice(1);
}

export interface ShotResult {
  hit: boolean;
  part: BodyPart | null;
  damage: number;
  crit: boolean;
  chance: number;
  rng: RngState;
}

/** Rolls a shot (GDD §4.3): hit, then body part for snap shots, damage and crit. */
export function resolveShot(
  world: World,
  shooter: Fighter,
  target: Fighter,
  options: ShotOptions,
  rng: RngState,
): ShotResult {
  const preview = shotPreview(world, shooter, target, options);
  if (preview.blocked) return { hit: false, part: null, damage: 0, crit: false, chance: 0, rng };
  let r = rng;
  const [roll, r1] = nextFloat(r);
  r = r1;
  if (roll * 100 >= preview.chance) {
    return { hit: false, part: null, damage: 0, crit: false, chance: preview.chance, rng: r };
  }
  let part = options.part;
  if (!options.aimed) {
    let pick: number;
    [pick, r] = nextInt(r, 0, 99);
    part = snapPart(pick);
  }
  const weapon = weaponOf(shooter);
  const [base, r2] = nextInt(r, weapon.damage[0], weapon.damage[1]);
  r = r2;
  const h = BALANCE.hit;
  const [critRoll, r3] = nextFloat(r);
  r = r3;
  const crit = critRoll * 100 < h.critBase + h.parts[part].crit;
  const damage = Math.max(
    1,
    Math.round(base * h.parts[part].damage * (crit ? h.critMultiplier : 1)),
  );
  return { hit: true, part, damage, crit, chance: preview.chance, rng: r };
}

/** Maps 0..99 onto the snap-shot weights. */
export function snapPart(pick: number): BodyPart {
  let acc = 0;
  for (const [part, weight] of Object.entries(BALANCE.hit.snapParts) as [BodyPart, number][]) {
    acc += weight;
    if (pick < acc) return part;
  }
  return 'torso';
}
