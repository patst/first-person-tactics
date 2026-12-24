/** Plain-data state of the simulation (GDD §3, ADR-0003). Serializable, no classes. */

/** A point on the ground: x to the east, z to the south (metres). */
export interface Vec2 {
  x: number;
  z: number;
}

/** An obstacle's footprint on the ground (axis-aligned box). */
export interface Box {
  min: Vec2;
  max: Vec2;
  /** Height in metres (for rendering and later line-of-sight). */
  height: number;
}

export interface World {
  /** The walkable area. */
  bounds: { min: Vec2; max: Vec2 };
  obstacles: Box[];
}

export type Stance = 'stand' | 'crouch';

export interface PlayerState {
  pos: Vec2;
  /** Heading, radians; 0 looks towards −z (north). */
  yaw: number;
  /** Up/down look, radians; positive looks up. */
  pitch: number;
  stance: Stance;
}

/** GDD §3.2: focus mode. */
export interface ClockState {
  /** Seconds of world time since the start; enemies, projectiles and effects use this. */
  worldTime: number;
  focus: { active: boolean; meter: number };
}

/** What the player does during one tick. Plain data, so ticks can be recorded and replayed. */
export interface TickInput {
  /** −1..1: forward (+) / back (−). */
  forward: number;
  /** −1..1: right (+) / left (−). */
  strafe: number;
  run: boolean;
  /** Look change this tick, radians. */
  lookYaw: number;
  lookPitch: number;
  /** Switch stance this tick. */
  toggleCrouch: boolean;
  /** Switch focus on/off this tick. */
  toggleFocus: boolean;
  /** An action (shot, reload) started this tick. */
  acted: boolean;
}

export interface SimState {
  tick: number;
  world: World;
  player: PlayerState;
  clock: ClockState;
}

export const NO_INPUT: TickInput = {
  forward: 0,
  strafe: 0,
  run: false,
  lookYaw: 0,
  lookPitch: 0,
  toggleCrouch: false,
  toggleFocus: false,
  acted: false,
};
