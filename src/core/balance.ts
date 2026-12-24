/**
 * Tunable numbers. Every value references the design section it comes from.
 * All of them are [Proposed] until playtests confirm them.
 */
export const BALANCE = {
  /** GDD §3.1: the simulation runs in fixed steps (seconds). */
  tickSeconds: 1 / 60,
  /** GDD §3.2: focus mode. */
  focus: {
    /** Full meter. */
    max: 100,
    /** Drain per real second while focus is on, whether or not the player moves. */
    drainPerSecond: 12,
    /** Refill per real second while focus is off. */
    refillPerSecond: 5,
    /** Focus can only be switched on with at least this much in the meter. */
    minToStart: 20,
    /** World time per action (a shot, a reload) while focus is on, in seconds. */
    actionWorldSeconds: 0.25,
  },
  /** GDD §4.1: movement, metres per second. */
  move: {
    walk: 2.2,
    run: 4.5,
    crouch: 1.2,
    /** The soldier is a circle of this radius for collisions (metres). */
    radius: 0.3,
    /** Eye height above the ground (metres). */
    eyeStand: 1.65,
    eyeCrouch: 1.05,
    /** Looking up/down is limited to ±this (radians). */
    maxPitch: 1.45,
  },
} as const;
