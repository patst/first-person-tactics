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
      endTurn: i === 60,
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

/** An enemy brain that is in a fight and shoots whenever it can. */
const fightBrain: EnemyBrain = (s, e) => ({
  ...idleBrain(s, e, 0),
  mind: { ...e.mind, mode: 'fight', awareness: 1 },
  fire: true,
});
const types = (events: { type: string }[]) => events.map((e) => e.type);

describe('combat turns (GDD §3.2)', () => {
  it('firing starts combat: the shot happens at once and uses one of two actions', () => {
    const s = stepSim(range(), { ...NO_INPUT, ...fireAt() });
    expect(types(s.events)).toEqual(expect.arrayContaining(['combatStarted', 'turn', 'shot']));
    expect(s.clock.combat).toMatchObject({ phase: 'player', actionsLeft: 1, turn: 1 });
    expect(s.player.ammo).toBe(BALANCE.weapons.carbine.magazine - 1);
    expect(s.player.action).toBeNull();
    // The world is frozen in the player's turn.
    const later = run(s, {}, 60);
    expect(later.clock.worldTime).toBe(s.clock.worldTime);
    expect(later.clock.combat?.phase).toBe('player');
  });

  it('an aimed shot costs both actions and ends the turn; a second one is refused', () => {
    const s = stepSim(range(), { ...NO_INPUT, ...fireAt() });
    expect(stepSim(s, { ...NO_INPUT, ...fireAt('e1', true) }).events).toContainEqual({
      type: 'rejected',
      reason: 'noActions',
    });
    const aimed = stepSim(range(), { ...NO_INPUT, ...fireAt('e1', true) });
    expect(aimed.clock.combat?.phase).toBe('enemy');
  });

  it('when no enemy fights after the enemy turn, real time resumes', () => {
    let s = stepSim(range(), { ...NO_INPUT, ...fireAt() });
    s = stepSim(s, { ...NO_INPUT, endTurn: true });
    expect(s.clock.combat?.phase).toBe('enemy');
    const { state, events } = once(s, {}, 3);
    expect(types(events)).toContain('combatEnded');
    expect(state.clock.combat).toBeNull();
  });

  it('in the enemy turn each fighting enemy acts once, then it is the player turn again', () => {
    let s = stepSim(range(), { ...NO_INPUT, ...fireAt() }, fightBrain);
    s = stepSim(s, { ...NO_INPUT, endTurn: true }, fightBrain);
    const { state, events } = once(s, {}, 120, fightBrain);
    expect(events.filter((e) => e.type === 'enemyActs')).toEqual([
      { type: 'enemyActs', enemyId: 'e1' },
    ]);
    expect(events.filter((e) => e.type === 'shot' && e.shooterId === 'e1')).toHaveLength(1);
    expect(events).toContainEqual({ type: 'turn', phase: 'player', turn: 2 });
    expect(state.clock.combat).toMatchObject({ phase: 'player', actionsLeft: 2, turn: 2 });
  });

  it('an enemy that spots the player starts combat with the player turn', () => {
    const { state, events } = once(range(), {}, 2, fightBrain);
    expect(types(events)).toContain('combatStarted');
    expect(state.clock.combat?.phase).toBe('player');
  });

  it('a move walks at most 4 m and then costs an action', () => {
    const s0 = stepSim(range(), { ...NO_INPUT, ...fireAt() }); // 1 action left
    const start = s0.player.pos;
    let s = s0;
    for (let i = 0; i < 120 && s.clock.combat?.phase === 'player'; i++) {
      s = stepSim(s, { ...NO_INPUT, strafe: 1, run: true });
    }
    const walked = Math.hypot(s.player.pos.x - start.x, s.player.pos.z - start.z);
    expect(walked).toBeCloseTo(BALANCE.combat.moveMetres, 1);
    // That used the last action, so the turn is over.
    expect(s.clock.combat).toMatchObject({ phase: 'enemy', actionsLeft: 0 });
  });

  it('a short step does not cost an action; stopping after a real move does', () => {
    const s0 = stepSim(range(), { ...NO_INPUT, ...fireAt() });
    const step = run(run(s0, { strafe: 1 }, 5), {}, 1);
    expect(step.clock.combat?.actionsLeft).toBe(1);
    const walk = run(run(s0, { strafe: 1 }, 30), {}, 1);
    expect(walk.clock.combat?.actionsLeft).toBe(0);
  });

  it('wounds bleed once per round in combat', () => {
    const s = range();
    const hurt = {
      ...s,
      player: { ...s.player, wounds: { ...s.player.wounds, bleeding: 2 } },
    };
    let x = stepSim(hurt, { ...NO_INPUT, ...fireAt() });
    x = run(x, {}, 300); // a long think in the player's turn costs nothing
    expect(x.player.hp).toBe(s.player.hp);
    x = stepSim(x, { ...NO_INPUT, endTurn: true });
    const { events } = once(x, {}, 3);
    expect(events).toContainEqual({ type: 'bled', id: 'player', damage: 2 });
  });

  it('a reload under way when combat starts finishes at once', () => {
    const s = range();
    const low = { ...s, player: { ...s.player, ammo: 3 } };
    let x = stepSim(low, { ...NO_INPUT, reload: true });
    expect(x.player.action?.kind).toBe('reload');
    x = stepSim(x, NO_INPUT, fightBrain);
    expect(x.clock.combat).not.toBeNull();
    expect(x.player.action).toBeNull();
    expect(x.player.ammo).toBe(BALANCE.weapons.carbine.magazine);
  });
});

describe('actions (GDD §4.3, §4.4)', () => {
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
    const low = { ...s, player: { ...s.player, ammo: 3 } };
    const busy = stepSim(low, { ...NO_INPUT, reload: true });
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
