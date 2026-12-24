import { describe, expect, it } from 'vitest';
import { BALANCE } from './balance';
import { createMission } from './scenario';
import { eyeHeight, idleBrain, stepSim, type EnemyBrain } from './sim';
import { NO_INPUT, type SimState, type TickInput } from './types';

const run = (s: SimState, input: Partial<TickInput>, ticks = 1, brain: EnemyBrain = idleBrain) => {
  for (let i = 0; i < ticks; i++) s = stepSim(s, { ...NO_INPUT, ...input }, brain);
  return s;
};
/** Runs ticks with one input on the first tick only; collects all events. */
const once = (
  s: SimState,
  input: Partial<TickInput>,
  ticks: number,
  brain: EnemyBrain = idleBrain,
) => {
  const events = [];
  s = stepSim(s, { ...NO_INPUT, ...input }, brain);
  events.push(...s.events);
  for (let i = 1; i < ticks; i++) {
    s = stepSim(s, NO_INPUT, brain);
    events.push(...s.events);
  }
  return { state: s, events };
};
const range = () => createMission('range', 7);
const fireAt = (id = 'e1', aimed = false) => ({
  fire: { targetId: id, aimed, part: 'torso' as const },
});
/** An enemy brain that shoots whenever it can. */
const shooterBrain: EnemyBrain = (s, e) => ({ ...idleBrain(s, e, 0), fire: true });

describe('simulation ticks (GDD §3.1, ADR-0003)', () => {
  it('is deterministic: the same inputs give the same state', () => {
    const inputs: TickInput[] = Array.from({ length: 200 }, (_, i) => ({
      ...NO_INPUT,
      forward: 1,
      strafe: i % 2 ? 0.5 : -0.5,
      lookYaw: 0.01,
      toggleFocus: i === 30,
      fire: i === 50 ? fireAt().fire : null,
    }));
    const play = () => inputs.reduce((s, input) => stepSim(s, input, shooterBrain), range());
    expect(play()).toEqual(play());
  });

  it('crouching lowers the eyes', () => {
    const s = range();
    expect(eyeHeight(run(s, { toggleCrouch: true }))).toBe(BALANCE.move.eyeCrouch);
    expect(eyeHeight(s)).toBe(BALANCE.move.eyeStand);
  });
});

describe('focus mode in the world (GDD §3.2)', () => {
  it('the world waits while the player stands still, and moves when they move', () => {
    let s = run(range(), { toggleFocus: true });
    const t = s.clock.worldTime;
    s = run(s, {}, 30);
    expect(s.clock.worldTime).toBe(t);
    s = run(s, { forward: 1, run: true }, 30);
    expect(s.clock.worldTime).toBeGreaterThan(t);
  });

  it('a shot in focus lets its time pass at once and resolves in the same tick', () => {
    const s = run(range(), { toggleFocus: true });
    const after = stepSim(s, { ...NO_INPUT, ...fireAt('e1', true) });
    expect(after.clock.worldTime - s.clock.worldTime).toBeCloseTo(BALANCE.actions.aimed);
    expect(after.events.some((e) => e.type === 'shot')).toBe(true);
    expect(after.player.ammo).toBe(BALANCE.weapons.carbine.magazine - 1);
    expect(after.player.action).toBeNull();
  });

  it('the first enemy shot at the player starts focus (Q9)', () => {
    const { state, events } = once(range(), {}, 30, shooterBrain);
    expect(events.some((e) => e.type === 'autoFocus')).toBe(true);
    expect(state.clock.focus.active).toBe(true);
    expect(state.enemies.e1!.hasShot).toBe(true);
  });
});

describe('actions (GDD §4.3, §4.4)', () => {
  it('in real time a snap shot fires after its duration and makes noise', () => {
    const ticks = Math.ceil(BALANCE.actions.snap / BALANCE.tickSeconds) + 1;
    const { events, state } = once(range(), fireAt(), ticks);
    const shot = events.find((e) => e.type === 'shot');
    expect(shot).toMatchObject({ shooterId: 'player', targetId: 'e1' });
    expect(state.player.ammo).toBe(BALANCE.weapons.carbine.magazine - 1);
  });

  it('rejects actions it cannot do', () => {
    const s = range();
    expect(stepSim(s, { ...NO_INPUT, ...fireAt('nobody') }).events).toContainEqual({
      type: 'rejected',
      reason: 'noTarget',
    });
    expect(stepSim(s, { ...NO_INPUT, reload: true }).events).toContainEqual({
      type: 'rejected',
      reason: 'fullMag',
    });
    expect(stepSim(s, { ...NO_INPUT, bandage: true }).events).toContainEqual({
      type: 'rejected',
      reason: 'notBleeding',
    });
    const busy = stepSim(s, { ...NO_INPUT, ...fireAt() });
    expect(stepSim(busy, { ...NO_INPUT, ...fireAt() }).events).toContainEqual({
      type: 'rejected',
      reason: 'busy',
    });
    const empty = { ...s, player: { ...s.player, ammo: 0 } };
    expect(stepSim(empty, { ...NO_INPUT, ...fireAt() }).events).toContainEqual({
      type: 'rejected',
      reason: 'noAmmo',
    });
  });

  it('reloading fills the magazine from a spare one', () => {
    const s = range();
    const low = { ...s, player: { ...s.player, ammo: 3 } };
    const { state } = once(
      low,
      { reload: true },
      Math.ceil(BALANCE.actions.reload / BALANCE.tickSeconds) + 1,
    );
    expect(state.player.ammo).toBe(BALANCE.weapons.carbine.magazine);
    expect(state.player.spareMags).toBe(s.player.spareMags - 1);
  });

  it('bandaging stops bleeding and keeps the player in place meanwhile', () => {
    const s = range();
    const hurt = {
      ...s,
      player: { ...s.player, wounds: { ...s.player.wounds, bleeding: 2 }, nextBleedAt: 100 },
    };
    let x = stepSim(hurt, { ...NO_INPUT, bandage: true });
    x = run(x, { forward: 1 }, 30);
    expect(x.player.pos).toEqual(s.player.pos);
    x = run(x, {}, Math.ceil(BALANCE.actions.bandage / BALANCE.tickSeconds));
    expect(x.player.wounds.bleeding).toBe(0);
    expect(x.player.bandages).toBe(s.player.bandages - 1);
  });
});

describe('the mission (GDD §4c)', () => {
  it('picking up the intel is a checkpoint; the extraction with it wins', () => {
    const s = range();
    const atIntel = { ...s, player: { ...s.player, pos: { ...s.mission.objective } } };
    const got = stepSim(atIntel, NO_INPUT);
    expect(got.mission.hasIntel).toBe(true);
    expect(got.events).toEqual(expect.arrayContaining([{ type: 'intel' }, { type: 'checkpoint' }]));
    const home = stepSim({ ...got, player: { ...got.player, pos: { x: 0, z: 16 } } }, NO_INPUT);
    expect(home.mission.status).toBe('won');
  });

  it('the extraction without the intel does nothing', () => {
    const s = range();
    expect(
      stepSim({ ...s, player: { ...s.player, pos: { x: 0, z: 16 } } }, NO_INPUT).mission.status,
    ).toBe('playing');
  });

  it('a downed player loses, and nothing moves after the end', () => {
    const s = range();
    const dying = {
      ...s,
      player: {
        ...s.player,
        hp: 1,
        wounds: { ...s.player.wounds, bleeding: 1 },
        nextBleedAt: 0.01,
      },
    };
    const lost = run(dying, {}, 2);
    expect(lost.mission.status).toBe('lost');
    expect(run(lost, { forward: 1 }, 10).player.pos).toEqual(lost.player.pos);
  });
});

describe('an action under way when focus starts (GDD §3.2)', () => {
  it('keeps world time running until it is done', () => {
    let s = createMission('range', 1);
    s = stepSim(s, { ...NO_INPUT, fire: { targetId: 'e1', aimed: false, part: 'torso' } });
    for (let i = 0; i < 30; i++) s = stepSim(s, NO_INPUT); // the snap shot is done
    s = stepSim(s, { ...NO_INPUT, reload: true });
    expect(s.player.action?.kind).toBe('reload');
    s = stepSim(s, { ...NO_INPUT, toggleFocus: true });
    expect(s.clock.focus.active).toBe(true);
    for (let i = 0; i < 60 * 2 + 5; i++) s = stepSim(s, NO_INPUT);
    expect(s.player.action).toBeNull();
    expect(s.player.ammo).toBe(20);
    // Once it is done, standing still freezes the world again.
    const t = s.clock.worldTime;
    s = stepSim(s, NO_INPUT);
    expect(s.clock.worldTime).toBe(t);
  });
});
