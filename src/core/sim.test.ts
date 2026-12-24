import { describe, expect, it } from 'vitest';
import { BALANCE } from './balance';
import { createSim, eyeHeight, stepSim } from './sim';
import { createTestYard } from './testWorld';
import { NO_INPUT } from './types';

describe('simulation ticks (GDD §3.1, ADR-0003)', () => {
  it('is deterministic: the same inputs give the same state', () => {
    const inputs = Array.from({ length: 120 }, (_, i) => ({
      ...NO_INPUT,
      forward: 1,
      strafe: i % 2 ? 0.5 : -0.5,
      lookYaw: 0.01,
      toggleFocus: i === 30,
    }));
    const run = () => inputs.reduce(stepSim, createSim(createTestYard(), { x: 0, z: 0 }));
    expect(run()).toEqual(run());
  });

  it('in focus the world waits while the player stands still', () => {
    let s = createSim(createTestYard(), { x: 0, z: 0 });
    s = stepSim(s, { ...NO_INPUT, toggleFocus: true });
    const t = s.clock.worldTime;
    for (let i = 0; i < 30; i++) s = stepSim(s, NO_INPUT);
    expect(s.clock.worldTime).toBe(t);
    expect(s.clock.focus.meter).toBeLessThan(BALANCE.focus.max);
    for (let i = 0; i < 30; i++) s = stepSim(s, { ...NO_INPUT, forward: 1, run: true });
    expect(s.clock.worldTime).toBeGreaterThan(t);
  });

  it('crouching lowers the eyes', () => {
    const s = createSim(createTestYard(), { x: 0, z: 0 });
    expect(eyeHeight(stepSim(s, { ...NO_INPUT, toggleCrouch: true }))).toBe(BALANCE.move.eyeCrouch);
    expect(eyeHeight(s)).toBe(BALANCE.move.eyeStand);
  });
});
