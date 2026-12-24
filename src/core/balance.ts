/**
 * Tunable numbers. Every value references the design section it comes from.
 * All of them are [Proposed] until playtests confirm them.
 */
export const BALANCE = {
  /** GDD §3.1: the simulation runs in fixed steps (seconds). */
  tickSeconds: 1 / 60,
  /** GDD §3.2: combat turns. */
  combat: {
    actionsPerTurn: 2,
    /** What each action costs in the player's turn. */
    cost: { snap: 1, aimed: 2, move: 1, reload: 1, bandage: 2 },
    /** A move in the player's turn: at most this far, and it only counts from this far. */
    moveMetres: 4,
    minMoveMetres: 0.5,
    /** An enemy's slot in the enemy turn lasts at most this long (world seconds) … */
    enemySlotMax: 1.2,
    /** … and ends this long after its shot has landed. */
    enemySlotAfterShot: 0.35,
    /** An enemy reloads this fast in its slot. */
    enemyReload: 0.6,
  },
  /** GDD §4.1: movement, metres per second. */
  move: {
    walk: 2.2,
    run: 4.5,
    crouch: 1.2,
    radius: 0.3,
    eyeStand: 1.65,
    eyeCrouch: 1.05,
    maxPitch: 1.45,
  },
  /** GDD §4.3: how long actions take in real time, in seconds (in combat the player's are instant). */
  actions: {
    snap: 0.25,
    aimed: 0.6,
    reload: 2,
    bandage: 3,
  },
  /** GDD §4.3, from round-based-game combat.md C1: hit chance terms (percent). */
  hit: {
    base: 30,
    marksmanshipFactor: 0.5,
    aimedBonus: 30,
    /** −% per metre beyond the weapon's effective range. */
    rangePenaltyPerMetre: 2,
    halfCover: 20,
    fullCover: 40,
    crouchedTarget: 10,
    movingShooter: 15,
    /** Per arm wound of the shooter, at most two count (GDD §4.4). */
    armWound: 15,
    maxArmWounds: 2,
    min: 5,
    max: 95,
    /** Snap shots land on a random part (weights add up to 100). */
    snapParts: { torso: 60, legs: 20, arms: 12, head: 8 },
    parts: {
      head: { hit: -25, damage: 1.5, crit: 10 },
      torso: { hit: 0, damage: 1, crit: 0 },
      arms: { hit: -15, damage: 0.75, crit: 0 },
      legs: { hit: -10, damage: 0.75, crit: 0 },
    },
    critBase: 5,
    critMultiplier: 1.5,
  },
  /** GDD §4.3: the body heights that line of sight and cover test (metres). */
  bodyHeights: {
    stand: { head: 1.6, torso: 1.25, legs: 0.5 },
    crouch: { head: 1.0, torso: 0.75, legs: 0.35 },
  },
  weapons: {
    carbine: {
      name: 'Carbine',
      damage: [10, 16],
      accuracy: 10,
      effectiveRange: 25,
      maxRange: 80,
      magazine: 20,
    },
    rifle: {
      name: 'Rifle',
      damage: [9, 14],
      accuracy: 5,
      effectiveRange: 25,
      maxRange: 80,
      magazine: 20,
    },
  },
  /** GDD §4.4: wounds. */
  wounds: {
    bleedPerHit: 1,
    bleedPerCrit: 2,
    maxBleeding: 3,
    /** HP lost per bleeding wound every bleedInterval world seconds. */
    bleedHp: 1,
    bleedInterval: 3,
    /** Speed lost per leg wound (fraction), at most maxLegSlow. */
    legSlow: 0.15,
    maxLegSlow: 0.45,
  },
  /** GDD §4b: noise radii (metres). Crouched walking makes none. */
  noise: {
    shot: 60,
    run: 10,
    walk: 4,
  },
  player: {
    hp: 40,
    marksmanship: 60,
    spareMags: 3,
    bandages: 2,
  },
  enemy: {
    hp: 30,
    marksmanship: 40,
    spareMags: 4,
    bandages: 0,
  },
  mission: {
    /** Walk this close to the intel to pick it up (metres). */
    pickupRadius: 1.5,
  },
} as const;
