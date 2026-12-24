import { BALANCE } from './balance';
import type { ClockState } from './types';

/**
 * GDD §3.2 focus mode: outside focus the world runs in real time. In focus, world time only
 * passes while the player moves (in proportion to their speed) or acts; standing still is a
 * full pause. The meter drains per real second while focus is on, refills while it is off,
 * and focus ends by itself when the meter is empty.
 */
export function toggleFocus(clock: ClockState): ClockState {
  const f = clock.focus;
  if (f.active) return { ...clock, focus: { ...f, active: false } };
  if (f.meter < BALANCE.focus.minToStart) return clock;
  return { ...clock, focus: { ...f, active: true } };
}

/**
 * Advances the clock by one step of `realDt` seconds.
 * @param activity 0..1: how fast the player moves, as a fraction of their run speed.
 * @param acted whether the player started an action this step.
 * @returns the new clock and the world time that passed (`worldDt`).
 */
export function stepClock(
  clock: ClockState,
  realDt: number,
  activity: number,
  acted: boolean,
): { clock: ClockState; worldDt: number } {
  const f = clock.focus;
  if (!f.active) {
    const meter = Math.min(BALANCE.focus.max, f.meter + BALANCE.focus.refillPerSecond * realDt);
    return {
      clock: { worldTime: clock.worldTime + realDt, focus: { active: false, meter } },
      worldDt: realDt,
    };
  }
  const scale = Math.min(1, Math.max(0, activity));
  const worldDt = realDt * scale + (acted ? BALANCE.focus.actionWorldSeconds : 0);
  const meter = Math.max(0, f.meter - BALANCE.focus.drainPerSecond * realDt);
  return {
    clock: { worldTime: clock.worldTime + worldDt, focus: { active: meter > 0, meter } },
    worldDt,
  };
}
