import type { SimState } from '../core';

/**
 * GDD §4c (Q15): checkpoints. The state is plain data, so a checkpoint is the state as JSON.
 * On PR previews the key carries the PR number, so a preview never touches the main game's
 * checkpoint (ADR-0006).
 */
const VERSION = 1;

export function checkpointKey(path = location.pathname): string {
  const pr = /pr-preview\/pr-(\d+)/.exec(path);
  return pr ? `fpt-checkpoint-pr${pr[1]}` : 'fpt-checkpoint';
}

export function saveCheckpoint(state: SimState): void {
  try {
    localStorage.setItem(
      checkpointKey(),
      JSON.stringify({ version: VERSION, state: { ...state, events: [], noises: [] } }),
    );
  } catch {
    // Storage full or blocked (private mode): the game goes on without checkpoints.
  }
}

export function loadCheckpoint(): SimState | null {
  try {
    const raw = localStorage.getItem(checkpointKey());
    if (!raw) return null;
    const data = JSON.parse(raw) as { version?: number; state?: SimState };
    return data.version === VERSION && data.state ? data.state : null;
  } catch {
    return null;
  }
}

export function clearCheckpoint(): void {
  try {
    localStorage.removeItem(checkpointKey());
  } catch {
    // ignore
  }
}
