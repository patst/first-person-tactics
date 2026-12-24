import type { SimState } from '../core';

/**
 * A small read-only window API for e2e tests and debugging. It must never change state:
 * tests drive the game through real keyboard, mouse and touch input.
 */
export interface DebugApi {
  version: string;
  getState(): SimState;
}

declare global {
  interface Window {
    __fpt?: DebugApi;
  }
}

export function installDebugApi(getState: () => SimState): void {
  window.__fpt = {
    version: __APP_VERSION__,
    getState: () => structuredClone(getState()),
  };
}
