import { BALANCE } from './balance';
import { stepClock, toggleFocus } from './clock';
import { look, walk } from './movement';
import type { SimState, TickInput, World } from './types';

/**
 * The simulation advances in fixed ticks (GDD §3.1, ADR-0003): the same start state and the
 * same inputs always give the same result, so ticks can be tested, replayed and later synced.
 */
export function createSim(world: World, start: { x: number; z: number; yaw?: number }): SimState {
  return {
    tick: 0,
    world,
    player: { pos: { x: start.x, z: start.z }, yaw: start.yaw ?? 0, pitch: 0, stance: 'stand' },
    clock: { worldTime: 0, focus: { active: false, meter: BALANCE.focus.max } },
  };
}

export function stepSim(state: SimState, input: TickInput): SimState {
  const dt = BALANCE.tickSeconds;
  let player = look(state.player, input.lookYaw, input.lookPitch);
  if (input.toggleCrouch) {
    player = { ...player, stance: player.stance === 'stand' ? 'crouch' : 'stand' };
  }
  const moved = walk(player, input, dt, state.world);
  player = moved.player;
  let clock = input.toggleFocus ? toggleFocus(state.clock) : state.clock;
  clock = stepClock(clock, dt, moved.activity, input.acted).clock;
  return { ...state, tick: state.tick + 1, player, clock };
}

/** Eye height for the stance (GDD §4.1). */
export function eyeHeight(state: SimState): number {
  return state.player.stance === 'crouch' ? BALANCE.move.eyeCrouch : BALANCE.move.eyeStand;
}
