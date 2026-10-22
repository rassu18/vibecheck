import { describe, it, expect } from 'vitest';
import {
  validateGroupName,
  validateDisplayName,
  validateInviteToken,
  validateAvatarKey,
  AVATAR_PRESETS,
} from '@/lib/validation/group';

describe('Group and Profile Input Validation', () => {
  describe('validateGroupName', () => {
    it('accepts valid group names within 2 to 50 characters', () => {
      const result = validateGroupName('Weekend Crew');
      expect(result.isValid).toBe(true);
      expect(result.value).toBe('Weekend Crew');
    });

    it('trims leading and trailing whitespace', () => {
      const result = validateGroupName('  Board Game Squad  ');
      expect(result.isValid).toBe(true);
      expect(result.value).toBe('Board Game Squad');
    });

    it('rejects names shorter than 2 characters', () => {
      const result = validateGroupName('A');
      expect(result.isValid).toBe(false);
      expect(result.error).toMatch(/at least 2 characters/i);
    });

    it('rejects names longer than 50 characters', () => {
      const longName = 'A'.repeat(51);
      const result = validateGroupName(longName);
      expect(result.isValid).toBe(false);
      expect(result.error).toMatch(/cannot exceed 50 characters/i);
    });

    it('rejects HTML/script tags in group names', () => {
      const result = validateGroupName('<script>alert("hack")</script>');
      expect(result.isValid).toBe(false);
      expect(result.error).toMatch(/invalid characters/i);
    });

    it('handles non-string types safely', () => {
      expect(validateGroupName(null).isValid).toBe(false);
      expect(validateGroupName(12345).isValid).toBe(false);
      expect(validateGroupName(undefined).isValid).toBe(false);
    });
  });

  describe('validateDisplayName', () => {
    it('accepts valid display names between 2 and 30 characters', () => {
      const result = validateDisplayName('Alex Johnson');
      expect(result.isValid).toBe(true);
      expect(result.value).toBe('Alex Johnson');
    });

    it('rejects display names shorter than 2 characters', () => {
      const result = validateDisplayName(' ');
      expect(result.isValid).toBe(false);
      expect(result.error).toMatch(/at least 2 characters/i);
    });

    it('rejects display names longer than 30 characters', () => {
      const longName = 'A'.repeat(31);
      const result = validateDisplayName(longName);
      expect(result.isValid).toBe(false);
      expect(result.error).toMatch(/cannot exceed 30 characters/i);
    });

    it('rejects HTML injection in display names', () => {
      const result = validateDisplayName('<img src=x onerror=alert(1)>');
      expect(result.isValid).toBe(false);
      expect(result.error).toMatch(/invalid characters/i);
    });
  });

  describe('validateInviteToken', () => {
    it('accepts valid base62 tokens between 8 and 64 characters', () => {
      expect(validateInviteToken('loop-7k9x2m').isValid).toBe(true);
      expect(validateInviteToken('ABCdef123456').isValid).toBe(true);
    });

    it('rejects tokens shorter than 8 characters', () => {
      expect(validateInviteToken('short').isValid).toBe(false);
    });

    it('rejects tokens with invalid punctuation or control characters', () => {
      expect(validateInviteToken('token with spaces').isValid).toBe(false);
      expect(validateInviteToken('token@bad!').isValid).toBe(false);
      expect(validateInviteToken('token;DROP TABLE').isValid).toBe(false);
    });

    it('handles non-string values safely', () => {
      expect(validateInviteToken(null).isValid).toBe(false);
      expect(validateInviteToken(undefined).isValid).toBe(false);
    });
  });

  describe('validateAvatarKey & AVATAR_PRESETS', () => {
    it('defines exactly the six supported avatar presets', () => {
      expect(AVATAR_PRESETS).toEqual([
        'avatar_1',
        'avatar_2',
        'avatar_3',
        'avatar_4',
        'avatar_5',
        'avatar_6',
      ]);
    });

    it('accepts each of the six supported avatar presets', () => {
      for (const preset of AVATAR_PRESETS) {
        const result = validateAvatarKey(preset);
        expect(result.isValid).toBe(true);
        expect(result.value).toBe(preset);
        expect(result.error).toBeUndefined();
      }
    });

    it('rejects null, undefined, and non-string values', () => {
      expect(validateAvatarKey(null)).toEqual({
        isValid: false,
        error: 'Avatar key must be text.',
      });
      expect(validateAvatarKey(undefined)).toEqual({
        isValid: false,
        error: 'Avatar key must be text.',
      });
      expect(validateAvatarKey(12345)).toEqual({
        isValid: false,
        error: 'Avatar key must be text.',
      });
      expect(validateAvatarKey(true)).toEqual({
        isValid: false,
        error: 'Avatar key must be text.',
      });
      expect(validateAvatarKey({})).toEqual({
        isValid: false,
        error: 'Avatar key must be text.',
      });
    });

    it('rejects empty strings and whitespace-only strings', () => {
      expect(validateAvatarKey('')).toEqual({
        isValid: false,
        error: 'Avatar key cannot be empty.',
      });
      expect(validateAvatarKey('   ')).toEqual({
        isValid: false,
        error: 'Avatar key cannot be empty.',
      });
      expect(validateAvatarKey('\t\n')).toEqual({
        isValid: false,
        error: 'Avatar key cannot be empty.',
      });
    });

    it('rejects unsupported but syntactically valid keys (e.g. avatar_7)', () => {
      const result7 = validateAvatarKey('avatar_7');
      expect(result7.isValid).toBe(false);
      expect(result7.error).toMatch(/must be one of the supported presets/i);
      expect(result7.value).toBeUndefined();

      const resultCustom = validateAvatarKey('custom_avatar_99');
      expect(resultCustom.isValid).toBe(false);
      expect(resultCustom.error).toMatch(/must be one of the supported presets/i);
    });

    it('rejects malformed keys containing spaces, punctuation, or script injection', () => {
      expect(validateAvatarKey('avatar 1').isValid).toBe(false);
      expect(validateAvatarKey('avatar 1').error).toMatch(/format is invalid/i);

      expect(validateAvatarKey('avatar_1!').isValid).toBe(false);
      expect(validateAvatarKey('avatar_1!').error).toMatch(/format is invalid/i);

      expect(validateAvatarKey('<script>alert(1)</script>').isValid).toBe(false);
      expect(validateAvatarKey('<script>alert(1)</script>').error).toMatch(/format is invalid/i);

      expect(validateAvatarKey('avatar.1').isValid).toBe(false);
      expect(validateAvatarKey('avatar.1').error).toMatch(/format is invalid/i);
    });

    it('rejects presets with leading or trailing whitespace', () => {
      expect(validateAvatarKey(' avatar_1').isValid).toBe(false);
      expect(validateAvatarKey('avatar_1 ').isValid).toBe(false);
    });

    it('rejects values longer than 20 characters', () => {
      const longKey = 'avatar_' + '1'.repeat(15); // length 22
      expect(longKey.length).toBeGreaterThan(20);
      const result = validateAvatarKey(longKey);
      expect(result.isValid).toBe(false);
      expect(result.error).toMatch(/format is invalid/i);
    });

    it('does not silently convert invalid values into avatar_1', () => {
      const result = validateAvatarKey('invalid_avatar');
      expect(result.isValid).toBe(false);
      expect(result.value).toBeUndefined();
    });
  });
});
