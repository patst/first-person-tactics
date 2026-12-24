import { BALANCE } from './balance';
import { resolveShot, weaponOf } from './combat';
import { look, moveAlong, walk } from './movement';
import { distance } from './sight';
import type {
  Action,
  ClockState,
  CombatState,
  Enemy,
  EnemyMind,
  Fighter,
  Noise,
  PlayerState,
  RngState,
  SimEvent,
  SimState,
  Stance,
  TickInput,
  Vec2,
} from './types';
import { applyHit, bandaged, bleed, bleedOnce } from './wounds';

/**
 * The simulation advances in fixed ticks (GDD §3.1, ADR-0003): the same start state, the same
 * inputs and the same brain always give the same result.
 *
 * Two modes (GDD §3.2):
 * - **Real time** while exploring: the player looks, moves and may start an action; then the
 *   world runs one tick: enemies think and move, actions that are due resolve, wounds bleed.
 * - **Combat turns**, from when an enemy spots the player or the player fires until no enemy
 *   fights any more. In the player's turn the world is frozen; the player has two actions and
 *   they happen at once. In the enemy turn each fighting enemy gets one slot, one after another,
 *   played out in world time.
 * Last in every tick, the mission is checked.
 */

/** What an enemy wants to do this tick. Decided in src/ai, applied here. */
export interface EnemyIntent {
  mind: EnemyMind;
  /** Ground direction, length 0..1 (fraction of the speed). */
  move: Vec2;
  run: boolean;
  yaw: number;
  stance: Stance;
  /** Start a snap shot at the player. */
  fire: boolean;
}

/** Pure decision function for one enemy (src/ai provides the real one). */
export type EnemyBrain = (state: SimState, enemy: Enemy, dt: number) => EnemyIntent;

/** An enemy that just stands there (tests, and before the AI is wired in). */
export const idleBrain: EnemyBrain = (_state, e) => ({
  mind: e.mind,
  move: { x: 0, z: 0 },
  run: false,
  yaw: e.yaw,
  stance: e.stance,
  fire: false,
});

/** Mutable working copy of one tick; only used inside stepSim. */
interface Tick {
  state: SimState;
  player: PlayerState;
  enemies: Record<string, Enemy>;
  clock: ClockState;
  rng: RngState;
  events: SimEvent[];
  noises: Noise[];
  now: number;
  /** The acting enemy's shot landed this tick. */
  actorShot: boolean;
}

type RejectReason = Extract<SimEvent, { type: 'rejected' }>['reason'];

export function stepSim(
  state: SimState,
  input: TickInput,
  brain: EnemyBrain = idleBrain,
): SimState {
  const player = look(state.player, input.lookYaw, input.lookPitch);
  if (state.mission.status !== 'playing') {
    return { ...state, tick: state.tick + 1, player, events: [], noises: [] };
  }
  const t: Tick = {
    state,
    player,
    enemies: { ...state.enemies },
    clock: state.clock,
    rng: state.rng,
    events: [],
    noises: [],
    now: state.clock.worldTime,
    actorShot: false,
  };

  // Firing at an enemy starts combat (GDD §3.2, Q22); the shot is then the first action.
  if (!t.clock.combat && input.fire && !t.player.downed) {
    const why = t.player.action ? 'busy' : cannotFire(t, input.fire.targetId);
    if (why) reject(t, why);
    else startCombat(t);
  }

  const combat = t.clock.combat;
  if (!combat) realTimeTick(t, input, brain);
  else if (combat.phase === 'player') playerTurnTick(t, input, combat);
  else enemyTurnTick(t, brain, combat);

  return finishTick(t);
}

// ---------------------------------------------------------------- real time

function realTimeTick(t: Tick, input: TickInput, brain: EnemyBrain): void {
  const dt = BALANCE.tickSeconds;
  let p = t.player;
  const bandaging = p.action?.kind === 'bandage';
  if (input.toggleCrouch && !bandaging) p = toggleStance(p);
  let activity = 0;
  if (!bandaging) {
    const moved = walk(p, input, dt, t.state.world);
    p = moved.player;
    activity = moved.activity;
  }
  t.player = { ...p, moving: activity > 0.1 };
  footsteps(t, activity, input.run);
  startRealTimeAction(t, input);

  t.now = t.state.clock.worldTime + dt;
  stepEnemies(t, brain, dt, () => true);
  resolveActions(t);
  bleedAll(t);
  t.clock = { ...t.clock, worldTime: t.now };

  // GDD §3.2 (Q22): an enemy that spots the player starts combat.
  if (t.state.enemyOrder.some((id) => isFighting(t.enemies[id]!))) startCombat(t);
}

/** Starts a reload or bandage in real time (a shot starts combat instead). */
function startRealTimeAction(t: Tick, input: TickInput): void {
  const p = t.player;
  const want = input.reload ? 'reload' : input.bandage ? 'bandage' : null;
  if (!want || p.downed) return;
  if (p.action) return reject(t, 'busy');
  const why = want === 'reload' ? cannotReload(p) : cannotBandage(p);
  if (why) return reject(t, why);
  const seconds = BALANCE.actions[want];
  t.player = { ...p, action: { kind: want, endsAt: t.now + seconds } };
}

// ---------------------------------------------------------------- combat

function startCombat(t: Tick): void {
  // GDD §3.2: what the player was doing in real time finishes at once.
  if (t.player.action) t.player = finishAction(t, t.player);
  t.clock = {
    ...t.clock,
    combat: {
      turn: 1,
      phase: 'player',
      actionsLeft: BALANCE.combat.actionsPerTurn,
      moveLeft: null,
      moved: 0,
      queue: null,
      actor: null,
      actorUntil: 0,
      actorFired: false,
      heard: [],
    },
  };
  t.events.push({ type: 'combatStarted' }, { type: 'turn', phase: 'player', turn: 1 });
}

/** GDD §3.2: the player's turn. The world is frozen; actions happen at once. */
function playerTurnTick(t: Tick, input: TickInput, combat: CombatState): void {
  const c = BALANCE.combat;
  let cs: CombatState = { ...combat };
  let p = t.player;
  if (input.toggleCrouch) p = toggleStance(p);

  // A move: walk as usual within the budget (Q21).
  const pushing = input.forward !== 0 || input.strafe !== 0;
  if (cs.moveLeft === 0 && !pushing) cs.moveLeft = null; // budget used up, stick released
  let activity = 0;
  if (pushing && cs.moveLeft !== 0 && (cs.moveLeft !== null || cs.actionsLeft >= c.cost.move)) {
    const left = cs.moveLeft ?? c.moveMetres;
    let moved = walk(p, input, BALANCE.tickSeconds, t.state.world);
    let d = distance(p.pos, moved.player.pos);
    if (d > left) {
      moved = walk(p, input, (BALANCE.tickSeconds * left) / d, t.state.world);
      d = distance(p.pos, moved.player.pos);
    }
    if (d > 0) {
      p = moved.player;
      activity = moved.activity;
      cs.moved = (cs.moveLeft === null ? 0 : cs.moved) + d;
      cs.moveLeft = Math.max(0, left - d);
      if (cs.moveLeft <= 1e-6) {
        cs.moveLeft = 0;
        cs.actionsLeft -= c.cost.move;
      }
    }
  } else if (!pushing && cs.moveLeft !== null && cs.moveLeft > 0) {
    cs = endMove(cs);
  }
  t.player = { ...p, moving: activity > 0.1 };
  footsteps(t, activity, input.run, cs);

  // Shots, reload, bandage (Q20).
  const want = input.fire ? 'fire' : input.reload ? 'reload' : input.bandage ? 'bandage' : null;
  if (want && !t.player.downed) {
    if (cs.moveLeft !== null && cs.moveLeft > 0) cs = endMove(cs);
    const cost =
      want === 'fire'
        ? input.fire!.aimed
          ? c.cost.aimed
          : c.cost.snap
        : want === 'reload'
          ? c.cost.reload
          : c.cost.bandage;
    const why =
      want === 'fire'
        ? cannotFire(t, input.fire!.targetId)
        : want === 'reload'
          ? cannotReload(t.player)
          : cannotBandage(t.player);
    if (why) reject(t, why);
    else if (cs.actionsLeft < cost) reject(t, 'noActions');
    else {
      const action: Action =
        want === 'fire'
          ? { kind: 'shoot', ...input.fire!, endsAt: t.now }
          : { kind: want, endsAt: t.now };
      const before = t.noises.length;
      t.player = finishAction(t, { ...t.player, action });
      cs.actionsLeft -= cost;
      cs.heard = [...cs.heard, ...t.noises.slice(before)];
    }
  }

  const done = cs.actionsLeft <= 0 && (cs.moveLeft === null || cs.moveLeft === 0);
  if ((input.endTurn || done) && !t.player.downed) {
    if (cs.moveLeft !== null && cs.moveLeft > 0) cs = endMove(cs);
    cs = {
      ...cs,
      phase: 'enemy',
      moveLeft: null,
      moved: 0,
      queue: null,
      actor: null,
    };
    t.events.push({ type: 'turn', phase: 'enemy', turn: cs.turn });
  }
  t.clock = { ...t.clock, combat: cs };
}

/** A move under way stops: it costs an action if it went far enough (Q21). */
function endMove(cs: CombatState): CombatState {
  const c = BALANCE.combat;
  const counts = cs.moved >= c.minMoveMetres;
  return {
    ...cs,
    moveLeft: null,
    moved: 0,
    actionsLeft: counts ? cs.actionsLeft - c.cost.move : cs.actionsLeft,
  };
}

/** GDD §3.2 (Q19): the enemy turn. Each fighting enemy acts once, one after another. */
function enemyTurnTick(t: Tick, brain: EnemyBrain, combat: CombatState): void {
  const c = BALANCE.combat;
  const dt = BALANCE.tickSeconds;
  const cs: CombatState = { ...combat };
  if (cs.queue === null) {
    // The turn begins: the enemies take in what the player did (shots heard, being shot at),
    // without moving yet, and then everyone who fights gets a slot.
    t.noises.push(...cs.heard);
    cs.heard = [];
    alertPass(t, brain);
    cs.queue = t.state.enemyOrder.filter((id) => isFighting(t.enemies[id]!));
  }
  t.now = t.state.clock.worldTime + dt;

  // Next actor.
  while (!cs.actor && cs.queue.length > 0) {
    const [id, ...rest] = cs.queue;
    cs.queue = rest;
    const e = t.enemies[id!]!;
    if (!isFighting(e)) continue;
    cs.actor = e.id;
    cs.actorUntil = t.now + c.enemySlotMax;
    cs.actorFired = false;
    // It may fire straight away in its slot.
    t.enemies[e.id] = { ...e, mind: { ...e.mind, nextShotAt: t.now } };
    t.events.push({ type: 'enemyActs', enemyId: e.id });
  }

  if (cs.actor) {
    const actor = cs.actor;
    // The actor and everyone not in the fight (patrols, searchers) move; the others wait.
    t.clock = { ...t.clock, combat: cs };
    stepEnemies(t, brain, dt, (e) => e.id === actor || e.mind.mode !== 'fight');
    if (t.enemies[actor]!.action?.kind === 'shoot') cs.actorFired = true;
    resolveActions(t);
    if (t.actorShot) cs.actorUntil = Math.min(cs.actorUntil, t.now + c.enemySlotAfterShot);
    const a = t.enemies[actor]!;
    if ((t.now >= cs.actorUntil - 1e-9 && !a.action) || a.downed) cs.actor = null;
    t.clock = { ...t.clock, worldTime: t.now, combat: cs };
    return;
  }

  // Everyone has acted: wounds bleed once (GDD §4.4), then the player's turn or real time.
  t.clock = { ...t.clock, worldTime: t.now };
  bleedRound(t);
  if (t.state.enemyOrder.some((id) => isFighting(t.enemies[id]!))) {
    const turn = cs.turn + 1;
    t.clock = {
      ...t.clock,
      combat: {
        ...cs,
        turn,
        phase: 'player',
        actionsLeft: c.actionsPerTurn,
        moveLeft: null,
        moved: 0,
        queue: null,
      },
    };
    t.events.push({ type: 'turn', phase: 'player', turn });
  } else {
    t.clock = { ...t.clock, combat: null };
    // Real-time bleeding starts over from now.
    t.player = { ...t.player, nextBleedAt: t.now + BALANCE.wounds.bleedInterval };
    for (const id of t.state.enemyOrder) {
      t.enemies[id] = { ...t.enemies[id]!, nextBleedAt: t.now + BALANCE.wounds.bleedInterval };
    }
    t.events.push({ type: 'combatEnded' });
  }
}

/** Every enemy's brain sees the current noises once, with no time passing. */
function alertPass(t: Tick, brain: EnemyBrain): void {
  const snapshot: SimState = {
    ...t.state,
    player: t.player,
    enemies: t.enemies,
    clock: t.clock,
    noises: t.noises,
  };
  for (const id of t.state.enemyOrder) {
    const e = t.enemies[id]!;
    if (e.downed) continue;
    const mind = brain(snapshot, e, 0).mind;
    if (e.mind.mode !== 'fight' && mind.mode === 'fight')
      t.events.push({ type: 'spotted', enemyId: id });
    t.enemies[id] = { ...e, mind };
  }
}

function isFighting(e: Enemy): boolean {
  return !e.downed && e.mind.mode === 'fight';
}

// ---------------------------------------------------------------- shared

function finishTick(t: Tick): SimState {
  const state = t.state;
  let mission = state.mission;
  const p = t.player;
  if (!mission.hasIntel && distance(p.pos, mission.objective) <= BALANCE.mission.pickupRadius) {
    mission = { ...mission, hasIntel: true };
    t.events.push({ type: 'intel' }, { type: 'checkpoint' });
  }
  const ex = mission.extraction;
  if (
    mission.hasIntel &&
    p.pos.x >= ex.min.x &&
    p.pos.x <= ex.max.x &&
    p.pos.z >= ex.min.z &&
    p.pos.z <= ex.max.z
  ) {
    mission = { ...mission, status: 'won' };
    t.events.push({ type: 'won' });
  }
  if (p.downed && mission.status === 'playing') {
    mission = { ...mission, status: 'lost' };
    t.events.push({ type: 'lost' });
  }
  return {
    ...state,
    tick: state.tick + 1,
    rng: t.rng,
    player: t.player,
    enemies: t.enemies,
    clock: t.clock,
    mission,
    noises: t.noises,
    events: t.events,
  };
}

function toggleStance<F extends Fighter>(f: F): F {
  return { ...f, stance: f.stance === 'stand' ? 'crouch' : 'stand' };
}

/** GDD §4b: footsteps; crouched walking is silent. In the player's turn they are heard later. */
function footsteps(t: Tick, activity: number, run: boolean, cs?: CombatState): void {
  if (activity <= 0.1 || t.player.stance !== 'stand') return;
  const noise: Noise = {
    at: t.player.pos,
    radius: run ? BALANCE.noise.run : BALANCE.noise.walk,
    kind: 'steps',
  };
  if (cs) cs.heard = [...cs.heard.filter((n) => n.kind !== 'steps'), noise];
  else t.noises.push(noise);
}

function reject(t: Tick, reason: RejectReason): void {
  t.events.push({ type: 'rejected', reason });
}

function cannotFire(t: Tick, targetId: string): RejectReason | null {
  const target = t.enemies[targetId];
  if (!target || target.downed) return 'noTarget';
  if (t.player.ammo <= 0) return 'noAmmo';
  return null;
}

function cannotReload(p: PlayerState): RejectReason | null {
  if (p.spareMags <= 0) return 'noAmmo';
  if (p.ammo >= weaponOf(p).magazine) return 'fullMag';
  return null;
}

function cannotBandage(p: PlayerState): RejectReason | null {
  if (p.wounds.bleeding === 0) return 'notBleeding';
  if (p.bandages <= 0) return 'noBandage';
  return null;
}

function stepEnemies(t: Tick, brain: EnemyBrain, dt: number, active: (e: Enemy) => boolean): void {
  const inCombat = t.clock.combat !== null;
  for (const id of t.state.enemyOrder) {
    const e = t.enemies[id]!;
    if (e.downed || !active(e)) continue;
    const snapshot: SimState = {
      ...t.state,
      player: t.player,
      enemies: t.enemies,
      clock: { ...t.clock, worldTime: t.now },
      // Last tick's noises too: a shot resolves after the enemies have moved in its tick.
      noises: [...t.state.noises, ...t.noises],
    };
    const intent = brain(snapshot, e, dt);
    let next: Enemy = { ...e, mind: intent.mind, yaw: intent.yaw, stance: intent.stance };
    const moved = moveAlong(next, intent.move, intent.run, dt, t.state.world);
    next = { ...moved.fighter, moving: moved.activity > 0.1 };
    // In combat only the acting enemy may fire, once per slot (GDD §3.2).
    const combat = t.clock.combat;
    const mayFire = !combat || (combat.actor === id && !combat.actorFired);
    if (!next.action) {
      if (intent.fire && mayFire && next.ammo > 0 && !t.player.downed) {
        next = {
          ...next,
          action: {
            kind: 'shoot',
            targetId: 'player',
            aimed: false,
            part: 'torso',
            endsAt: t.now + BALANCE.actions.snap,
          },
        };
      } else if (next.ammo === 0 && next.spareMags > 0) {
        const seconds = inCombat ? BALANCE.combat.enemyReload : BALANCE.actions.reload;
        next = { ...next, action: { kind: 'reload', endsAt: t.now + seconds } };
      }
    }
    if (e.mind.mode !== 'fight' && intent.mind.mode === 'fight') {
      t.events.push({ type: 'spotted', enemyId: id });
    }
    t.enemies[id] = next;
  }
}

function resolveActions(t: Tick): void {
  if (t.player.action && t.player.action.endsAt <= t.now + 1e-9)
    t.player = finishAction(t, t.player);
  for (const id of t.state.enemyOrder) {
    const e = t.enemies[id]!;
    if (e.action && e.action.endsAt <= t.now + 1e-9) {
      if (e.action.kind === 'shoot' && id === t.clock.combat?.actor) t.actorShot = true;
      t.enemies[id] = finishAction(t, e);
    }
  }
}

function finishAction<F extends Fighter>(t: Tick, f: F): F {
  const action = f.action!;
  const done = { ...f, action: null };
  if (action.kind === 'reload') {
    t.events.push({ type: 'reloaded', id: f.id });
    return { ...done, ammo: weaponOf(f).magazine, spareMags: f.spareMags - 1 };
  }
  if (action.kind === 'bandage') {
    t.events.push({ type: 'bandaged', id: f.id });
    return bandaged(done);
  }
  // A shot: the round is gone and the noise carries, hit or miss (GDD §4b).
  const shooter = { ...done, ammo: f.ammo - 1 };
  t.noises.push({
    at: shooter.pos,
    radius: BALANCE.noise.shot,
    kind: 'shot',
    targetId: action.targetId,
  });
  const isPlayer = action.targetId === 'player';
  const target: Fighter | undefined = isPlayer ? t.player : t.enemies[action.targetId];
  if (!target || target.downed) return shooter;
  const r = resolveShot(
    t.state.world,
    shooter,
    target,
    { aimed: action.aimed, part: action.part },
    t.rng,
  );
  t.rng = r.rng;
  t.events.push({
    type: 'shot',
    shooterId: f.id,
    targetId: target.id,
    hit: r.hit,
    part: r.part,
    damage: r.damage,
    crit: r.crit,
    chance: r.chance,
  });
  if (r.hit && r.part) {
    const hurt = applyHit(target, r.part, r.damage, r.crit, t.now);
    if (hurt.downed) t.events.push({ type: 'downed', id: target.id });
    if (isPlayer) t.player = hurt as PlayerState;
    else t.enemies[target.id] = hurt as Enemy;
  }
  if (isPlayer && 'hasShot' in shooter && !shooter.hasShot) return { ...shooter, hasShot: true };
  return shooter;
}

/** Real time: bleeding wounds cost HP every few seconds (GDD §4.4). */
function bleedAll(t: Tick): void {
  bleedWith(t, (f) => bleed(f, t.now));
}

/** Combat: bleeding wounds cost HP once per round, at the end of the enemy turn (GDD §3.2). */
function bleedRound(t: Tick): void {
  bleedWith(t, (f) => bleedOnce(f, t.now));
}

function bleedWith(
  t: Tick,
  bleedFn: <F extends Fighter>(f: F) => { fighter: F; lost: number },
): void {
  const p = bleedFn(t.player);
  if (p.lost > 0) {
    t.player = p.fighter;
    t.events.push({ type: 'bled', id: 'player', damage: p.lost });
    if (p.fighter.downed) t.events.push({ type: 'downed', id: 'player' });
  }
  for (const id of t.state.enemyOrder) {
    const e = bleedFn(t.enemies[id]!);
    if (e.lost > 0) {
      t.enemies[id] = e.fighter;
      t.events.push({ type: 'bled', id, damage: e.lost });
      if (e.fighter.downed) t.events.push({ type: 'downed', id });
    }
  }
}

/** Eye height for the player's stance (GDD §4.1). */
export function eyeHeight(state: SimState): number {
  return state.player.stance === 'crouch' ? BALANCE.move.eyeCrouch : BALANCE.move.eyeStand;
}
