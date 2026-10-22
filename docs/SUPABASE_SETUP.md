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
   - Copy **anon public key** $\rightarrow$ paste as `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`.
   - Copy **service_role secret key** $\rightarrow$ paste as `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.
     > ⚠️ **CAUTION:** The `service_role` key bypasses Row-Level Security. Keep it strictly on the server and never expose it to client code.

---

## 2. Configure Local Environment

Create your `.env.local` file by copying the template:

```powershell
# In d:\friendloop (Windows PowerShell):
Copy-Item .env.example .env.local
```

Fill in your actual project values:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-id>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

*(Note: `.env.local` is already in `.gitignore` and will never be committed).*

---

## 3. Applying the Version-Controlled Migrations

### Method A: Supabase Dashboard SQL Editor (Recommended & Easiest)

1. Open your project dashboard at [supabase.com](https://supabase.com).
2. Click **SQL Editor** in the left menu.
3. Click **"+ New query"**.
4. Copy the entire contents of [`supabase/migrations/20261022000000_init_friendloop_schema.sql`](../supabase/migrations/20261022000000_init_friendloop_schema.sql).
5. Paste into the SQL editor and click **Run** (or `Ctrl + Enter`).
   - Output will indicate: `Success. No rows returned`.
6. Open a second query window, copy the contents of [`supabase/seed.sql`](../supabase/seed.sql), paste, and click **Run**.
   - Inserts initial approved questions that meet all Content Safety guidelines.

### Method B: Supabase CLI (Optional)

```powershell
# Link to your remote project and push migrations:
npx.cmd supabase link --project-ref <your-project-id>
npx.cmd supabase db push
```

---

## 4. How to Verify RLS Policies and Schema

In your Supabase project dashboard:

1. **Verify Tables & Constraints:**
   - Go to **Table Editor** (left menu).
   - Confirm four tables are present:
     - `profiles`
     - `groups`
     - `group_members`
     - `question_library`
2. **Verify Row-Level Security (RLS) is Enabled:**
   - Go to **Authentication** $\rightarrow$ **Policies** (or **Database** $\rightarrow$ **Tables**).
   - Confirm that all 4 tables display an active **"RLS Enabled"** green badge.
   - Policies defined:
     - `profiles`: `profiles_select_policy` (self + group peers), `profiles_update_own` (self only).
     - `groups`: `groups_select_members_only` (private room rule), `groups_insert_creator_only`, `groups_update_creator_only`, `groups_delete_creator_only`.
     - `group_members`: `group_members_select_policy` (members only), `group_members_delete_policy` (leave/kick).
     - `question_library`: `question_library_select_approved` (`review_status = 'approved'` and `is_active = true`).
3. **Verify Stored Procedures:**
   - Go to **Database** $\rightarrow$ **Functions**.
   - Confirm functions exist: `create_group_secure`, `preview_group_invite`, `join_group_via_invite`, `rotate_group_invite_token`, `generate_secure_token`, `handle_new_user`.
