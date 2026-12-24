import { describe, expect, it } from 'vitest';
import { BALANCE } from './balance';
import { stepClock, toggleFocus } from './clock';
import type { ClockState } from './types';

const off: ClockState = { worldTime: 0, focus: { active: false, meter: 50 } };
const on: ClockState = { worldTime: 0, focus: { active: true, meter: 50 } };

describe('focus mode (GDD §3.2)', () => {
  it('outside focus the world runs in real time and the meter refills', () => {
    const { clock, worldDt } = stepClock(off, 1, 0, false);
    expect(worldDt).toBe(1);
    expect(clock.focus.meter).toBe(50 + BALANCE.focus.refillPerSecond);
  });

  it('in focus, standing still pauses the world but still drains the meter', () => {
    const { clock, worldDt } = stepClock(on, 1, 0, false);
    expect(worldDt).toBe(0);
    expect(clock.worldTime).toBe(0);
    expect(clock.focus.meter).toBe(50 - BALANCE.focus.drainPerSecond);
  });

  it('in focus, world time follows the player speed, and actions cost a slice of time', () => {
    expect(stepClock(on, 1, 0.5, false).worldDt).toBe(0.5);
    expect(stepClock(on, 1, 3, false).worldDt).toBe(1); // capped at real time
    expect(stepClock(on, 0.1, 0, true).worldDt).toBeCloseTo(BALANCE.focus.actionWorldSeconds);
  });

  it('focus ends by itself when the meter is empty', () => {
    const { clock } = stepClock({ worldTime: 0, focus: { active: true, meter: 1 } }, 1, 0, false);
    expect(clock.focus).toEqual({ active: false, meter: 0 });
  });

  it('focus needs a minimum meter to start, and can always be switched off', () => {
    const low = { worldTime: 0, focus: { active: false, meter: BALANCE.focus.minToStart - 1 } };
    expect(toggleFocus(low)).toBe(low);
    expect(toggleFocus(off).focus.active).toBe(true);
    expect(toggleFocus(on).focus.active).toBe(false);
  });

  it('does not change the input clock', () => {
    const copy = structuredClone(on);
    stepClock(on, 1, 1, true);
    toggleFocus(on);
    expect(on).toEqual(copy);
  });
});
