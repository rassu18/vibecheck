/**
 * Input validation & security constraints for FriendLoop groups and profiles.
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
