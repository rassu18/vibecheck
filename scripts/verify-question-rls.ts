
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Missing Supabase URL or publishable/anon key in environment.");
}

const email = process.env.RLS_TEST_EMAIL ?? "";
const password = process.env.RLS_TEST_PASSWORD ?? "";

if (!email || !password) {
  throw new Error("Set RLS_TEST_EMAIL and RLS_TEST_PASSWORD in your local environment.");
}

const client = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const fixtureIds = [
  "973d0334-b970-4e61-95ff-d8a043511ec7", // approved + active
  "4b52246d-4660-4e7d-92ad-dace8ce9bd75", // pending + active
  "a3280c27-df43-463e-8e17-c7fc54eef964", // approved + inactive
];

async function main() {
  const { data: session, error: signInError } =
    await client.auth.signInWithPassword({ email, password });

  if (signInError || !session.session) {
    throw new Error(`Sign-in failed: ${signInError?.message ?? "No session returned"}`);
  }

  const { data, error } = await client
    .from("question_library")
    .select("id, prompt, review_status, is_active")
    .in("id", fixtureIds);

  if (error) {
    throw new Error(`RLS query failed: ${error.message}`);
  }

  const rows = data ?? [];
  const expectedVisibleId = fixtureIds[0];

  if (rows.length !== 1 || rows[0].id !== expectedVisibleId) {
    throw new Error(
      `RLS assertion failed. Expected only ${expectedVisibleId}; received: ${JSON.stringify(rows)}`
    );
  }

  console.log("PASS: authenticated user sees only the approved, active fixture.");
  console.log(JSON.stringify(rows, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
