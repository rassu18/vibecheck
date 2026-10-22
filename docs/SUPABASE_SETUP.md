# Supabase Setup & Secure Migration Guide for FriendLoop

This guide details the exact steps required to set up the free Supabase PostgreSQL database and Anonymous Authentication for FriendLoop Milestone 2.

---

## 1. Dashboard Steps to Create Your Project (Free Tier)

1. **Sign in to Supabase:**
   - Navigate to [https://supabase.com](https://supabase.com) and log in.
2. **Create New Project:**
   - Click **"New Project"**.
   - **Name:** `friendloop`
   - **Database Password:** Generate a strong password (store securely).
   - **Region:** Select the region closest to you (e.g., `South Asia (Mumbai)`, `US East (N. Virginia)`).
   - **Pricing Plan:** Select **Free ($0/month)**.
   - Click **"Create new project"** (takes ~1-2 minutes to provision).
3. **Enable Anonymous Authentication:**
   - In your project dashboard, navigate to **Authentication** (left sidebar) $\rightarrow$ **Providers**.
   - Scroll down to the **Anonymous** provider.
   - Toggle **Enable Anonymous Sign-ins** to **ON**.
   - Click **Save**.
4. **Retrieve API Keys:**
   - In the left sidebar, click **Project Settings** (gear icon) $\rightarrow$ **API**.
   - Copy **Project URL** $\rightarrow$ paste as `NEXT_PUBLIC_SUPABASE_URL` in `.env.local`.
   - Copy **anon public / publishable key** $\rightarrow$ paste as `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`.
   - Copy **service_role secret key** $\rightarrow$ paste as `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.
     > ⚠️ **CAUTION:** The `service_role` key bypasses Row-Level Security. Keep it strictly on the server and never expose it to client code.

---

## 2. Configure Local Environment

Ensure `.env.local` exists in `d:\friendloop`:

```powershell
# In d:\friendloop (Windows PowerShell):
Copy-Item .env.example .env.local
```

Fill in your actual project values:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-id>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=eyJhbGciOi...
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

*(Note: `.env.local` is already in `.gitignore` and will never be committed).*

---

## 3. Applying the Hardened Migration (Run from Scratch)

> **Important:** The migration [`supabase/migrations/20261022000000_init_friendloop_schema.sql`](../supabase/migrations/20261022000000_init_friendloop_schema.sql) has been fully hardened to eliminate recursive RLS, enforce atomic RPC group creation, and apply strict least-privilege table grants. It is designed to be executed from scratch on a clean database.

### Supabase Dashboard SQL Editor (Recommended)

1. Open your project dashboard at [supabase.com](https://supabase.com).
2. Click **SQL Editor** in the left menu.
3. Click **"+ New query"**.
4. Copy the entire contents of [`supabase/migrations/20261022000000_init_friendloop_schema.sql`](../supabase/migrations/20261022000000_init_friendloop_schema.sql).
5. Paste into the SQL editor and click **Run** (or `Ctrl + Enter`).
   - Output will indicate: `Success. No rows returned`.
6. Open a second query window, copy the contents of [`supabase/seed.sql`](../supabase/seed.sql), paste, and click **Run**.
   - Inserts initial approved questions that meet all Content Safety guidelines.

---

## 4. How to Verify RLS Policies and Schema Invariants

### Automated Verification Script in Supabase SQL Editor

Open a new query in the SQL Editor, copy and run [`supabase/tests/verify_security_schema.sql`](../supabase/tests/verify_security_schema.sql).

This script performs 6 automated database-level assertions and raises an explicit exception if any invariant fails:
1. **RLS Status Check:** Verifies RLS is enabled on `profiles`, `groups`, `group_members`, and `question_library`.
2. **Search Path & Security Definer Check:** Verifies all 9 functions are `SECURITY DEFINER` and have their search path locked to `pg_catalog, public`.
3. **Table Privilege Grant Check:** Verifies that neither `anon` nor `authenticated` has direct `INSERT` on `groups` or direct `INSERT`/`UPDATE` on `group_members`.
4. **Function Privilege Grant Check:** Verifies `generate_secure_token` is revoked from `PUBLIC, anon, authenticated` and `create_group_secure` is revoked from `anon`.
5. **Token Rejection Check:** Tests that `preview_group_invite` rejects invalid or malformed tokens.
6. **Content Safety Policy Check:** Verifies that unapproved questions cannot be read by application roles.

### Summary of the Hardened Permission Model

| Role | `profiles` | `groups` | `group_members` | `question_library` | RPC Functions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`anon`** | None | None | None | None | `preview_group_invite` only |
| **`authenticated`** | `SELECT` (self + group peers via RLS)<br>`UPDATE` (self only via RLS) | `SELECT` (members via RLS)<br>`UPDATE`, `DELETE` (creator via RLS)<br>*(Direct INSERT denied)* | `SELECT` (members via RLS)<br>`DELETE` (leave/kick via RLS)<br>*(Direct INSERT/UPDATE denied)* | `SELECT` (approved & active questions only via RLS) | `create_group_secure`<br>`join_group_via_invite`<br>`rotate_group_invite_token`<br>`preview_group_invite` |
| **`service_role`** | Full admin | Full admin | Full admin | Full admin (Curator) | All |
