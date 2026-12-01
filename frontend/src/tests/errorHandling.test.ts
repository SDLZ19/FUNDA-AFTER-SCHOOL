import { describe, expect, it } from 'vitest';
import { getErrorMessage } from '../api/client';

describe('getErrorMessage', () => {
  it('returns ordinary JavaScript error messages', () => {
    expect(getErrorMessage(new Error('Network unavailable'))).toBe('Network unavailable');
  });

  it('returns a fallback for unknown failures', () => {
    expect(getErrorMessage({ unexpected: true })).toBe('An unexpected error occurred.');
  });
});
