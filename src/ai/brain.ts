import {
  angleDiff,
  coverOf,
  distance,
  yawTo,
  type EnemyBrain,
  type EnemyIntent,
  type EnemyMind,
  type Enemy,
  type SimState,
  type Vec2,
} from '../core';
import { AI } from './balance';
import { findPath } from './nav';
import { awarenessRate, canSee } from './perception';

/**
 * GDD §4b: patrol → suspicious → search → fight. Enemies see in a cone and hear shots and
 * footsteps; once alerted they go where they last saw or heard you, look around, and give up
 * after a while. In a fight they look for a crate between you and them and shoot from there.
 * Pure: same state in, same intent out.
 */
export const simpleBrain: EnemyBrain = (state, e, dt) => {
  const now = state.clock.worldTime;
  const p = state.player;
  const m: EnemyMind = { ...e.mind };
  const sees = canSee(state.world, e, p);

  // ---- perception ----
  if (sees) {
    m.awareness = Math.min(1, m.awareness + awarenessRate(state.world, e, p) * dt);
    if (m.awareness >= AI.awareness.suspicious) m.lastKnown = { ...p.pos };
  } else if (m.mode === 'patrol' || m.mode === 'suspicious') {
    m.awareness = Math.max(0, m.awareness - AI.awareness.decay * dt);
  }
  for (const noise of state.noises) {
    if (distance(e.pos, noise.at) > noise.radius) continue;
    if (noise.kind === 'shot' && noise.targetId === e.id) {
      // Shot at: it knows where you are and fights back.
      m.lastKnown = { ...noise.at };
      m.awareness = 1;
    } else if (noise.kind === 'shot') {
      if (m.mode === 'fight') {
        if (!sees) m.lastKnown = { ...noise.at };
      } else if (distance(noise.at, e.pos) > 0.01) {
        enter(m, 'search', now);
        m.lastKnown = { ...noise.at };
        m.awareness = Math.max(m.awareness, AI.awareness.afterShot);
      }
    } else if (m.mode === 'patrol') {
      enter(m, 'suspicious', now + AI.times.suspiciousLook);
      m.lastKnown = { ...noise.at };
    }
  }
  if (m.awareness >= 1 && m.mode !== 'fight') enter(m, 'fight', now);
  else if (sees && m.mode === 'patrol' && m.awareness >= AI.awareness.suspicious) {
    enter(m, 'suspicious', now + AI.times.suspiciousLook);
  }

  // ---- behaviour ----
  const idle: EnemyIntent = {
    mind: m,
    move: { x: 0, z: 0 },
    run: false,
    yaw: e.yaw,
    stance: 'stand',
    fire: false,
  };
  switch (m.mode) {
    case 'patrol':
      return patrol(e, m, now, dt, state);
    case 'suspicious': {
      const yaw = m.lastKnown ? turn(e.yaw, yawTo(e.pos, m.lastKnown), AI.turn.calm * dt) : e.yaw;
      if (now >= m.waitUntil) {
        if (m.awareness < AI.awareness.suspicious) {
          enter(m, 'patrol', now);
          m.lastKnown = null;
        } else enter(m, 'search', now);
      }
      return { ...idle, yaw };
    }
    case 'search': {
      if (m.lastKnown && distance(e.pos, m.lastKnown) > AI.nav.arrive) {
        return goTo(e, m, m.lastKnown, false, dt, state);
      }
      if (m.waitUntil === 0) m.waitUntil = now + AI.times.searchLook;
      if (now >= m.waitUntil) {
        enter(m, 'patrol', now);
        m.awareness = 0;
        m.lastKnown = null;
        return idle;
      }
      // Look around while waiting.
      return { ...idle, yaw: e.yaw + AI.turn.calm * 0.4 * dt };
    }
    case 'fight':
      return fight(e, m, sees, now, dt, state);
  }
};

function enter(m: EnemyMind, mode: EnemyMind['mode'], waitUntil: number): void {
  if (m.mode === mode) return;
  m.mode = mode;
  m.waitUntil = mode === 'search' || mode === 'patrol' ? 0 : waitUntil;
  m.path = [];
  m.coverSpot = null;
  m.rethinkAt = 0;
}

function patrol(e: Enemy, m: EnemyMind, now: number, dt: number, state: SimState): EnemyIntent {
  const stay: EnemyIntent = {
    mind: m,
    move: { x: 0, z: 0 },
    run: false,
    yaw: e.yaw,
    stance: 'stand',
    fire: false,
  };
  const goal = e.patrol[m.patrolIndex % e.patrol.length]!;
  if (distance(e.pos, goal) <= AI.nav.arrive) {
    if (e.patrol.length === 1) return stay;
    if (m.waitUntil === 0) m.waitUntil = now + AI.times.patrolStop;
    if (now < m.waitUntil) return stay;
    m.patrolIndex = (m.patrolIndex + 1) % e.patrol.length;
    m.waitUntil = 0;
    m.path = [];
    return stay;
  }
  return goTo(e, m, goal, false, dt, state);
}

function fight(
  e: Enemy,
  m: EnemyMind,
  sees: boolean,
  now: number,
  dt: number,
  state: SimState,
): EnemyIntent {
  const p = state.player;
  if (!sees) {
    m.coverSpot = null;
    if (m.lastKnown && distance(e.pos, m.lastKnown) > AI.nav.arrive)
      return goTo(e, m, m.lastKnown, true, dt, state);
    enter(m, 'search', now);
    return { mind: m, move: { x: 0, z: 0 }, run: false, yaw: e.yaw, stance: 'stand', fire: false };
  }
  if (now >= m.rethinkAt) {
    m.coverSpot = pickCover(state, e);
    m.rethinkAt = now + AI.times.rethinkCover;
    m.path = [];
  }
  if (m.coverSpot && distance(e.pos, m.coverSpot) > AI.nav.arrive) {
    return goTo(e, m, m.coverSpot, true, dt, state);
  }
  const yaw = turn(e.yaw, yawTo(e.pos, p.pos), AI.turn.fight * dt);
  const facing = Math.abs(angleDiff(yaw, yawTo(e.pos, p.pos))) < 0.15;
  let fire = false;
  if (facing && now >= m.nextShotAt) {
    fire = true;
    m.nextShotAt = now + AI.times.shotInterval;
  }
  return { mind: m, move: { x: 0, z: 0 }, run: false, yaw, stance: 'stand', fire };
}

/** Walks along a (cached) path towards `goal`, facing the way it goes. */
function goTo(
  e: Enemy,
  m: EnemyMind,
  goal: Vec2,
  run: boolean,
  dt: number,
  state: SimState,
): EnemyIntent {
  const last = m.path[m.path.length - 1];
  if (!last || distance(last, goal) > 0.5) m.path = findPath(state.world, e.pos, goal);
  while (m.path.length > 1 && distance(e.pos, m.path[0]!) <= AI.nav.arrive)
    m.path = m.path.slice(1);
  const next = m.path[0];
  if (!next)
    return { mind: m, move: { x: 0, z: 0 }, run, yaw: e.yaw, stance: 'stand', fire: false };
  const dx = next.x - e.pos.x;
  const dz = next.z - e.pos.z;
  const len = Math.hypot(dx, dz) || 1;
  const yaw = turn(e.yaw, yawTo(e.pos, next), (run ? AI.turn.fight : AI.turn.calm) * dt);
  return { mind: m, move: { x: dx / len, z: dz / len }, run, yaw, stance: 'stand', fire: false };
}

function turn(from: number, to: number, maxStep: number): number {
  const d = angleDiff(to, from);
  return from + Math.max(-maxStep, Math.min(maxStep, d));
}

/**
 * GDD §4b: a spot next to a crate that hides the enemy's legs from the player (half cover)
 * while it can still shoot over it; close to the enemy and near its preferred range.
 */
export function pickCover(state: SimState, e: Enemy): Vec2 | null {
  const p = state.player;
  let best: Vec2 | null = null;
  let bestScore = -Infinity;
  for (const box of state.world.obstacles) {
    if (box.height > 1.2) continue;
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    const gap = AI.nav.clearance + 0.15;
    const spots: Vec2[] = [
      { x: box.min.x - gap, z: cz },
      { x: box.max.x + gap, z: cz },
      { x: cx, z: box.min.z - gap },
      { x: cx, z: box.max.z + gap },
    ];
    for (const s of spots) {
      const toSpot = distance(e.pos, s);
      if (toSpot > AI.cover.maxDistance) continue;
      const cover = coverOf(state.world, p, { pos: s, stance: 'stand' });
      if (cover !== 'half' && cover !== 'full') continue;
      const score =
        (cover === 'full' ? 20 : 10) -
        toSpot -
        0.3 * Math.abs(distance(s, p.pos) - AI.cover.preferredRange);
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
  }
  return best;
}
