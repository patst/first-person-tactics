/** GDD §4b: enemy perception and behaviour numbers. All [Proposed]. */
export const AI = {
  sight: {
    range: 40,
    /** Half the view cone, radians (110° cone). */
    halfAngle: (55 * Math.PI) / 180,
    /** Closer than this they notice you whatever way they face. */
    feel: 2,
  },
  /** Awareness per second when seen: base × (1 − distance / range) + floor. */
  awareness: {
    base: 1.6,
    floor: 0.2,
    /** Closer than this: spotted at once. */
    instant: 4,
    crouched: 0.5,
    halfCover: 0.7,
    fullCover: 0.4,
    /** Lost per second when nothing is seen (patrol and suspicious only). */
    decay: 0.15,
    suspicious: 0.3,
    /** After hearing a shot. */
    afterShot: 0.6,
  },
  /** World seconds. */
  times: {
    patrolStop: 2,
    suspiciousLook: 3,
    searchLook: 6,
    shotInterval: 1.4,
    rethinkCover: 4,
  },
  /** Turn speeds, radians per second. */
  turn: { calm: 3, fight: 7 },
  cover: {
    /** Cover spots further than this from the enemy are ignored (metres). */
    maxDistance: 12,
    /** Preferred distance to the player (metres). */
    preferredRange: 15,
  },
  nav: {
    cell: 0.5,
    /** Clearance around obstacles for paths (metres). */
    clearance: 0.4,
    arrive: 0.35,
  },
} as const;
