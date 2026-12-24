import { BALANCE } from './balance';
import { resolveShot, weaponOf } from './combat';
import { startFocus, stepClock, toggleFocus } from './clock';
import { look, moveAlong, walk } from './movement';
import { distance } from './sight';
import type {
  ClockState,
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
import { applyHit, bandaged, bleed } from './wounds';

/**
 * The simulation advances in fixed ticks (GDD §3.1, ADR-0003): the same start state, the same
 * inputs and the same brain always give the same result.
 *
 * Order in a tick: the player looks, moves and may start an action (real time); the clock works
 * out how much world time passes (focus, §3.2); the world then runs in sub-steps of at most one
 * tick: enemies think and move, actions that are due resolve, wounds bleed. Last, the mission.
 */

/** What an enemy wants to do this sub-step. Decided in src/ai, applied here. */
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
}

export function stepSim(
  state: SimState,
  input: TickInput,
  brain: EnemyBrain = idleBrain,
): SimState {
  const dt = BALANCE.tickSeconds;
  let player = look(state.player, input.lookYaw, input.lookPitch);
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
  };

  // ---- the player, in real time ----
  player = t.player;
  const bandaging = player.action?.kind === 'bandage';
  if (input.toggleCrouch && !bandaging) {
    player = { ...player, stance: player.stance === 'stand' ? 'crouch' : 'stand' };
  }
  let activity = 0;
  if (!bandaging) {
    const moved = walk(player, input, dt, state.world);
    player = moved.player;
    activity = moved.activity;
  }
  player = { ...player, moving: activity > 0.1 };
  if (activity > 0.1 && player.stance === 'stand') {
    // GDD §4b: footsteps; crouched walking is silent.
    t.noises.push({
      at: player.pos,
      radius: input.run ? BALANCE.noise.run : BALANCE.noise.walk,
      kind: 'steps',
    });
  }
  t.player = player;
  const actionSeconds = startPlayerAction(t, input);

  // ---- the clock (GDD §3.2) ----
  if (input.toggleFocus) t.clock = toggleFocus(t.clock);
  // An action already under way (started before focus) counts as acting: world time runs.
  const busy = actionSeconds === 0 && state.player.action !== null && t.player.action !== null;
  const { clock, worldDt } = stepClock(t.clock, dt, busy ? 1 : activity, actionSeconds);
  t.clock = clock;

  // ---- the world, in sub-steps of world time ----
  const steps = worldDt > 0 ? Math.ceil(worldDt / dt - 1e-9) : 0;
  const sub = steps > 0 ? worldDt / steps : 0;
  for (let i = 0; i < steps; i++) {
    t.now = state.clock.worldTime + sub * (i + 1);
    stepEnemies(t, brain, sub);
    resolveActions(t);
    bleedAll(t);
  }
  t.clock = { ...t.clock, worldTime: state.clock.worldTime + worldDt };

  // ---- the mission (GDD §4c) ----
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

/** Starts a shot, reload or bandage; returns its duration (world seconds) or 0. */
function startPlayerAction(t: Tick, input: TickInput): number {
  const p = t.player;
  const a = BALANCE.actions;
  const want = input.fire ? 'fire' : input.reload ? 'reload' : input.bandage ? 'bandage' : null;
  if (!want || p.downed) return 0;
  const reject = (reason: Extract<SimEvent, { type: 'rejected' }>['reason']) => {
    t.events.push({ type: 'rejected', reason });
    return 0;
  };
  if (p.action) return reject('busy');
  let seconds: number;
  if (want === 'fire' && input.fire) {
    const target = t.enemies[input.fire.targetId];
    if (!target || target.downed) return reject('noTarget');
    if (p.ammo <= 0) return reject('noAmmo');
    seconds = input.fire.aimed ? a.aimed : a.snap;
    t.player = { ...p, action: { kind: 'shoot', ...input.fire, endsAt: t.now + seconds } };
  } else if (want === 'reload') {
    if (p.ammo >= weaponOf(p).magazine || p.spareMags <= 0)
      return reject(p.spareMags <= 0 ? 'noAmmo' : 'fullMag');
    seconds = a.reload;
    t.player = { ...p, action: { kind: 'reload', endsAt: t.now + seconds } };
  } else {
    if (p.wounds.bleeding === 0) return reject('notBleeding');
    if (p.bandages <= 0) return reject('noBandage');
    seconds = a.bandage;
    t.player = { ...p, action: { kind: 'bandage', endsAt: t.now + seconds } };
  }
  return seconds;
}

function stepEnemies(t: Tick, brain: EnemyBrain, dt: number): void {
  for (const id of t.state.enemyOrder) {
    const e = t.enemies[id]!;
    if (e.downed) continue;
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
    if (!next.action) {
      if (intent.fire && next.ammo > 0 && !t.player.downed) {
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
        next = { ...next, action: { kind: 'reload', endsAt: t.now + BALANCE.actions.reload } };
      }
    }
    if (e.mind.mode !== 'fight' && intent.mind.mode === 'fight') {
      t.events.push({ type: 'spotted', enemyId: id });
      // GDD §3.2 (Q9, proposed): being spotted at close range starts focus too.
      if (distance(next.pos, t.player.pos) < BALANCE.focus.autoSpotDistance) autoFocus(t);
    }
    t.enemies[id] = next;
  }
}

function autoFocus(t: Tick): void {
  const before = t.clock.focus.active;
  t.clock = startFocus(t.clock);
  if (!before && t.clock.focus.active) t.events.push({ type: 'autoFocus' });
}

function resolveActions(t: Tick): void {
  if (t.player.action && t.player.action.endsAt <= t.now + 1e-9)
    t.player = finishAction(t, t.player);
  for (const id of t.state.enemyOrder) {
    const e = t.enemies[id]!;
    if (e.action && e.action.endsAt <= t.now + 1e-9) t.enemies[id] = finishAction(t, e);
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
  if (isPlayer && 'hasShot' in shooter && !shooter.hasShot) {
    // GDD §3.2 (Q9): the first shot an enemy fires at you starts focus.
    autoFocus(t);
    return { ...shooter, hasShot: true };
  }
  return shooter;
}

function bleedAll(t: Tick): void {
  const p = bleed(t.player, t.now);
  if (p.lost > 0) {
    t.player = p.fighter;
    t.events.push({ type: 'bled', id: 'player', damage: p.lost });
    if (p.fighter.downed) t.events.push({ type: 'downed', id: 'player' });
  }
  for (const id of t.state.enemyOrder) {
    const e = bleed(t.enemies[id]!, t.now);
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
