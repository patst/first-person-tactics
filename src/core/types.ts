/** Plain-data state of the simulation (GDD §3, ADR-0003). Serializable, no classes. */

/** A point on the ground: x to the east, z to the south (metres). */
export interface Vec2 {
  x: number;
  z: number;
}

/** An obstacle's footprint on the ground (axis-aligned box from the ground up). */
export interface Box {
  min: Vec2;
  max: Vec2;
  /** Height in metres. Low boxes (≤ 1.2 m) are crates you can shoot over. */
  height: number;
}

export interface World {
  /** The walkable area. */
  bounds: { min: Vec2; max: Vec2 };
  obstacles: Box[];
}

export type Stance = 'stand' | 'crouch';

/** GDD §4.4: where a hit lands. */
export type BodyPart = 'head' | 'torso' | 'arms' | 'legs';
export const BODY_PARTS: readonly BodyPart[] = ['head', 'torso', 'arms', 'legs'];

export type WeaponId = 'carbine' | 'rifle';

/** GDD §4.4: hits per body part, and open bleeding wounds. */
export interface Wounds {
  head: number;
  torso: number;
  arms: number;
  legs: number;
  bleeding: number;
}

/** Something a fighter is busy with; it ends at a moment of world time (GDD §4.3). */
export type Action =
  | { kind: 'shoot'; targetId: string; aimed: boolean; part: BodyPart; endsAt: number }
  | { kind: 'reload'; endsAt: number }
  | { kind: 'bandage'; endsAt: number };

/** The player and the enemies share these fields. */
export interface Fighter {
  id: string;
  pos: Vec2;
  /** Heading, radians; 0 looks towards −z (north). */
  yaw: number;
  stance: Stance;
  hp: number;
  maxHp: number;
  /** 0..100; adds to the hit chance (GDD §4.3). */
  marksmanship: number;
  weapon: WeaponId;
  /** Rounds in the magazine, and full magazines left. */
  ammo: number;
  spareMags: number;
  bandages: number;
  wounds: Wounds;
  /** World time of the next bleeding loss. */
  nextBleedAt: number;
  action: Action | null;
  downed: boolean;
  /** Moved fast enough this tick to shake the aim (GDD §4.3). */
  moving: boolean;
}

export interface PlayerState extends Fighter {
  /** Up/down look, radians; positive looks up. */
  pitch: number;
}

/** GDD §4b: what an enemy is doing in its head. Owned by src/ai, stored here. */
export type EnemyMode = 'patrol' | 'suspicious' | 'search' | 'fight';

export interface EnemyMind {
  mode: EnemyMode;
  /** 0..1: how sure it is that someone is there; 1 = spotted. */
  awareness: number;
  /** Where it last saw or heard the player. */
  lastKnown: Vec2 | null;
  /** World time until which it waits (search pause, patrol stop). */
  waitUntil: number;
  patrolIndex: number;
  /** Waypoints it is walking along. */
  path: Vec2[];
  /** Where it decided to take cover, if anywhere. */
  coverSpot: Vec2 | null;
  /** World time when it may pick a new cover spot. */
  rethinkAt: number;
  /** World time of its next shot. */
  nextShotAt: number;
}

export interface Enemy extends Fighter {
  patrol: Vec2[];
  mind: EnemyMind;
  /** It has shot at the player at least once. */
  hasShot: boolean;
}

/** GDD §3.2: combat goes turn by turn; exploring is real time. */
export interface CombatState {
  /** Counts from 1. */
  turn: number;
  phase: 'player' | 'enemy';
  /** Actions left in the player's turn. */
  actionsLeft: number;
  /** Metres left of the move under way; null when no move is under way; 0 when used up (waiting for the stick to be released). */
  moveLeft: number | null;
  /** Metres walked in the move under way. */
  moved: number;
  /** Enemies still to act in this enemy turn, in order; null until the enemy turn has begun. */
  queue: string[] | null;
  /** The enemy acting now (enemy turn), and when its slot ends (world time). */
  actor: string | null;
  actorUntil: number;
  /** The actor has started its one shot of this slot. */
  actorFired: boolean;
  /** Noises made in the player's turn, heard by the enemies when their turn starts. */
  heard: Noise[];
}

export interface ClockState {
  /** Seconds of world time since the start; enemies, actions and bleeding use it. */
  worldTime: number;
  /** Null while exploring (real time). */
  combat: CombatState | null;
}

/** GDD §4c: the mission. */
export interface MissionState {
  name: 'yard' | 'range';
  /** Where the intel lies. */
  objective: Vec2;
  /** Walk in here with the intel to win. */
  extraction: { min: Vec2; max: Vec2 };
  hasIntel: boolean;
  status: 'playing' | 'won' | 'lost';
}

export interface RngState {
  seed: number;
  state: number;
}

/** What the player asks for during one tick. Plain data, so ticks can be recorded and replayed. */
export interface TickInput {
  /** −1..1: forward (+) / back (−). */
  forward: number;
  /** −1..1: right (+) / left (−). */
  strafe: number;
  run: boolean;
  /** Look change this tick, radians. */
  lookYaw: number;
  lookPitch: number;
  toggleCrouch: boolean;
  /** End the player's turn in combat (GDD §3.2). */
  endTurn: boolean;
  /** Start a shot at an enemy (GDD §4.3). */
  fire: { targetId: string; aimed: boolean; part: BodyPart } | null;
  reload: boolean;
  bandage: boolean;
}

/** A sound the enemies can hear this tick (GDD §4b). */
export interface Noise {
  at: Vec2;
  radius: number;
  kind: 'shot' | 'steps';
  /** For a shot: who it was fired at, so the target knows it is under fire (GDD §4b). */
  targetId?: string;
}

export type SimEvent =
  | {
      type: 'shot';
      shooterId: string;
      targetId: string;
      hit: boolean;
      part: BodyPart | null;
      damage: number;
      crit: boolean;
      chance: number;
    }
  | { type: 'reloaded'; id: string }
  | { type: 'bandaged'; id: string }
  | { type: 'bled'; id: string; damage: number }
  | { type: 'downed'; id: string }
  | { type: 'spotted'; enemyId: string }
  | { type: 'combatStarted' }
  | { type: 'combatEnded' }
  | { type: 'turn'; phase: 'player' | 'enemy'; turn: number }
  | { type: 'enemyActs'; enemyId: string }
  | { type: 'intel' }
  | { type: 'checkpoint' }
  | { type: 'won' }
  | { type: 'lost' }
  | {
      type: 'rejected';
      reason:
        | 'noAmmo'
        | 'busy'
        | 'noTarget'
        | 'noBandage'
        | 'notBleeding'
        | 'fullMag'
        | 'noActions'
        | 'notYourTurn';
    };

export interface SimState {
  tick: number;
  rng: RngState;
  world: World;
  player: PlayerState;
  enemies: Record<string, Enemy>;
  enemyOrder: string[];
  clock: ClockState;
  mission: MissionState;
  /** Sounds made during the last tick, for the enemies' hearing next tick. */
  noises: Noise[];
  /** What happened during the last tick (for the view and the HUD). */
  events: SimEvent[];
}

export const NO_INPUT: TickInput = {
  forward: 0,
  strafe: 0,
  run: false,
  lookYaw: 0,
  lookPitch: 0,
  toggleCrouch: false,
  endTurn: false,
  fire: null,
  reload: false,
  bandage: false,
};
