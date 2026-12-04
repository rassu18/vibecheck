/**
 * Input validation & security constraints for VibeCheck groups and profiles.
 * Mirrors database check constraints and prevents invalid or malicious input.
 */

export interface ValidationResult<T = string> {
  isValid: boolean;
  value?: T;
  error?: string;
}

/**
 * Validates a group name:
 * - Must be between 2 and 50 characters after trimming
 * - Disallows dangerous HTML/script characters
 */
export function validateGroupName(rawName: unknown): ValidationResult<string> {
  if (typeof rawName !== 'string') {
    return { isValid: false, error: 'Group name must be text.' };
  }

  const clean = rawName.trim().replace(/[\u0000-\u001F\u007F-\u009F]/g, '');

  if (clean.length < 2) {
    return { isValid: false, error: 'Group name must be at least 2 characters long.' };
  }

  if (clean.length > 50) {
    return { isValid: false, error: 'Group name cannot exceed 50 characters.' };
  }

  if (/<[a-z][\s\S]*>/i.test(clean)) {
    return { isValid: false, error: 'Group name contains invalid characters.' };
  }

  return { isValid: true, value: clean };
}

/**
 * Validates a player display name:
 * - Must be between 2 and 30 characters after trimming
 * - Disallows dangerous HTML/script characters
 */
export function validateDisplayName(rawName: unknown): ValidationResult<string> {
  if (typeof rawName !== 'string') {
    return { isValid: false, error: 'Display name must be text.' };
  }

  const clean = rawName.trim().replace(/[\u0000-\u001F\u007F-\u009F]/g, '');

  if (clean.length < 2) {
    return { isValid: false, error: 'Display name must be at least 2 characters long.' };
  }

  if (clean.length > 30) {
    return { isValid: false, error: 'Display name cannot exceed 30 characters.' };
  }

  if (/<[a-z][\s\S]*>/i.test(clean)) {
    return { isValid: false, error: 'Display name contains invalid characters.' };
  }

  return { isValid: true, value: clean };
}

/**
 * Validates an invite token:
 * - Must be between 8 and 64 alphanumeric characters
 */
export function validateInviteToken(rawToken: unknown): ValidationResult<string> {
  if (typeof rawToken !== 'string') {
    return { isValid: false, error: 'Invite token must be text.' };
  }

  const clean = rawToken.trim();

  if (clean.length < 8 || clean.length > 64) {
    return { isValid: false, error: 'Invalid invite token length.' };
  }

  // Base62 alphanumeric check
  if (!/^[a-zA-Z0-9_-]+$/.test(clean)) {
    return { isValid: false, error: 'Invite token contains invalid characters.' };
  }

  return { isValid: true, value: clean };
}

/**
 * Validates either a 5-character VibeCheck squad invite code
 * or an 8-64 character VibeCheck invite token.
 */
export function validateInviteCodeOrToken(rawInput: unknown): ValidationResult<string> {
  if (typeof rawInput !== 'string') {
    return { isValid: false, error: 'Invite code or token must be text.' };
  }

  const clean = rawInput.trim();

  if (/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/.test(clean)) {
    return { isValid: true, value: clean };
  }

  return validateInviteToken(clean);
}

/**
 * Supported avatar presets for VibeCheck player profiles.
 */
export const AVATAR_PRESETS = [
  'avatar_1',
  'avatar_2',
  'avatar_3',
  'avatar_4',
  'avatar_5',
  'avatar_6',
] as const;

export type AvatarPreset = (typeof AVATAR_PRESETS)[number];

const AVATAR_KEY_REGEX = /^[a-zA-Z0-9_-]{1,20}$/;

/**
 * Validates a player avatar key:
 * - Must be a string matching ^[a-zA-Z0-9_-]{1,20}$
 * - Must be one of the six supported AVATAR_PRESETS ('avatar_1' to 'avatar_6')
 * - Rejects null, undefined, non-string values, empty strings, whitespace, unsupported presets, and malformed keys
 * - Does not silently fall back to 'avatar_1'; returns an explicit ValidationResult error
 */
export function validateAvatarKey(rawKey: unknown): ValidationResult<string> {
  if (typeof rawKey !== 'string') {
    return { isValid: false, error: 'Avatar key must be text.' };
  }

  const trimmed = rawKey.trim();
  if (trimmed.length === 0) {
    return { isValid: false, error: 'Avatar key cannot be empty.' };
  }

  // Must match format strictly without leading/trailing whitespace
  if (rawKey !== trimmed || !AVATAR_KEY_REGEX.test(rawKey)) {
    return { isValid: false, error: 'Avatar key format is invalid.' };
  }

  if (!(AVATAR_PRESETS as readonly string[]).includes(rawKey)) {
    return { isValid: false, error: 'Avatar key must be one of the supported presets.' };
  }

  return { isValid: true, value: rawKey };
}
