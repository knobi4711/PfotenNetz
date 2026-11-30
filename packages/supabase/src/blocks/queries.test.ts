import { describe, expect, it } from 'vitest';
import { blockUserErrorMessage, validateBlockUser } from './queries';

describe('user blocks', () => {
  it('requires a user id', () => {
    expect(validateBlockUser('  ')).toContain('Nutzer-ID');
    expect(validateBlockUser('user-1')).toBeNull();
  });

  it('explains duplicate and self blocks', () => {
    expect(blockUserErrorMessage({ code: '23505' })).toContain('bereits');
    expect(blockUserErrorMessage({ code: '23514' })).toContain('selbst');
  });

  it('keeps the message from a rejected request', () => {
    expect(blockUserErrorMessage(new Error('Netzwerkfehler'))).toBe('Netzwerkfehler');
    expect(blockUserErrorMessage({ code: '42501' })).toContain('erneut');
  });

  it('falls back when nothing usable is left', () => {
    expect(blockUserErrorMessage(null)).toBe('Blockierung konnte nicht gespeichert werden.');
  });
});
