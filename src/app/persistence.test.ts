import { describe, expect, it } from 'vitest';
import { checkpointKey } from './persistence';

describe('checkpoint key (ADR-0006)', () => {
  it('keeps PR previews apart from the main game', () => {
    expect(checkpointKey('/first-person-tactics/')).toBe('fpt-checkpoint');
    expect(checkpointKey('/first-person-tactics/pr-preview/pr-3/')).toBe('fpt-checkpoint-pr3');
  });
});
