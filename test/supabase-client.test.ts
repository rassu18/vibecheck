import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createClient } from '@/lib/supabase/client';
import { createAdminClient } from '@/lib/supabase/admin';

describe('Supabase Client Utilities & Security Guards', () => {
  const originalEnv = process.env;
  let originalWindow: typeof globalThis.window;

  beforeEach(() => {
    process.env = { ...originalEnv };
    originalWindow = global.window;
  });

  afterEach(() => {
    process.env = originalEnv;
    global.window = originalWindow;
  });

  describe('Browser Client (createClient)', () => {
    it('throws a helpful configuration error if public keys are missing', () => {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      expect(() => createClient()).toThrowError(/Missing Supabase public configuration/i);
    });

    it('initializes cleanly when NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is provided', () => {
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'publishable-test-key-12345';

      const client = createClient();
      expect(client).toBeDefined();
      expect(typeof client.from).toBe('function');
      expect(typeof client.auth.signInAnonymously).toBe('function');
    });

    it('initializes cleanly when legacy NEXT_PUBLIC_SUPABASE_ANON_KEY is provided', () => {
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test-key-12345';

      const client = createClient();
      expect(client).toBeDefined();
      expect(typeof client.from).toBe('function');
      expect(typeof client.auth.signInAnonymously).toBe('function');
    });
  });

  describe('Admin Client Security Guard (createAdminClient)', () => {
    it('blocks invocation with a Security Violation if window is defined', () => {
      // In jsdom environment, window is defined
      expect(() => createAdminClient()).toThrowError(
        /Security Violation: createAdminClient must never be invoked in the browser/i
      );
    });

    it('throws error in server environment when secret key is missing', () => {
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;

      // Simulate Node.js server environment (no window object)
      // @ts-expect-error - simulating node server environment
      delete global.window;

      expect(() => createAdminClient()).toThrowError(/Missing Supabase server configuration/i);
    });

    it('initializes admin client in server environment when keys exist', () => {
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-secret-key-12345';

      // Simulate Node.js server environment
      // @ts-expect-error - simulating node server environment
      delete global.window;

      const admin = createAdminClient();
      expect(admin).toBeDefined();
      expect(typeof admin.from).toBe('function');
    });
  });
});
