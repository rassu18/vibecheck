
import { createClient } from "@supabase/supabase-js";
import { loadEnvFile } from "node:process";

loadEnvFile(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anonKey || !serviceRoleKey) {
  throw new Error(
    "Missing Supabase URL, publishable/anon key, or local service-role key."
  );
}

const admin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const userClient = createClient(url, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const email = `friendloop_trigger_${suffix}@example.test`;
  const password = `Temp_${suffix}_Aa1!`;

  let userId: string | undefined;

  try {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        display_name:
          "Alice\t\nControlChars_WithExtraPaddingBeyondThirtyCharacters",
        avatar_key: "invalid<script>alert(1)</script>_avatar!",
      },
    });

    if (error) throw new Error(`Create test user failed: ${error.message}`);
    if (!data.user) throw new Error("No user returned from createUser.");

    userId = data.user.id;

    const { data: signedIn, error: signInError } =
      await userClient.auth.signInWithPassword({ email, password });

    if (signInError || !signedIn.session) {
      throw new Error(`Test-user sign-in failed: ${signInError?.message ?? "No session"}`);
    }

    const { data: profile, error: profileError } = await userClient
      .from("profiles")
      .select("id, display_name, avatar_key, is_anonymous")
      .eq("id", userId)
      .single();

    if (profileError) throw new Error(`Profile query failed: ${profileError.message}`);
    if (!profile) throw new Error("Auth trigger did not create a profile.");
    if (profile.id !== userId) throw new Error("Profile user ID does not match.");

    const expectedName = "AliceControlChars_WithExtraPad";

    if (profile.display_name !== expectedName) {
      throw new Error(
        `Unexpected display_name: ${JSON.stringify(profile.display_name)}; ` +
        `expected ${JSON.stringify(expectedName)}`
      );
    }

    if (/[\x00-\x1F\x7F]/.test(profile.display_name)) {
      throw new Error("Display name still contains control characters.");
    }

    if (profile.display_name.length > 30) {
      throw new Error("Display name exceeds 30 characters.");
    }

    if (profile.avatar_key !== "avatar_1") {
      throw new Error(`Unexpected avatar_key: ${profile.avatar_key}`);
    }

    console.log("PASS: auth trigger created and sanitized the profile.");
    console.log(
      JSON.stringify(
        {
          profileId: profile.id,
          displayName: profile.display_name,
          displayNameLength: profile.display_name.length,
          avatarKey: profile.avatar_key,
        },
        null,
        2
      )
    );
  } finally {
    if (userId) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) {
        console.error(
          `CLEANUP FAILED for test user ${userId}: ${error.message}. ` +
          "Delete this disposable user via Supabase Dashboard > Authentication > Users."
        );
        throw error;
      }

      console.log("Test user cleanup successful.");
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
