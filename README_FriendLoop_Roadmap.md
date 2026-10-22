# FriendLoop — Product Vision & Technical Roadmap

FriendLoop is a mobile-first social party game designed for friend groups. It enables anyone to spin up a group, invite friends via a lightweight shareable link, play asynchronous social games, reveal answers dramatically, tally points, and share results that encourage new groups to join.

---

## 1. Product Vision & Core Value Proposition

- **The Problem:** Most online party games require everyone to be on the same WiFi network, seated at a computer, or synchronously online at the exact same second with heavy app downloads. Casual friend groups want playful social banter that fits their actual schedules.
- **The Solution:** A lightweight, frictionless web app optimized for mobile browsers. Anyone can create a room in five seconds, paste an invite link into WhatsApp or iMessage, and friends can jump straight in as guests without entering passwords or installing an app.
- **The First End-to-End Loop:**
  $$\text{Create Group} \longrightarrow \text{Invite Friends} \longrightarrow \text{Friends Join as Guests} \longrightarrow \text{Play Challenge} \longrightarrow \text{Reveal Results} \longrightarrow \text{View Scores} \longrightarrow \text{Share Recap}$$

---

## 2. Architecture & Technology Stack

Designed for a lean team, low operational complexity, and strict \$0 initial budget:

- **Application Framework:** [Next.js](https://nextjs.org/) (App Router, React 19, TypeScript)
  - Unified fullstack repository supporting client components, Server Actions, Route Handlers, and dynamic OpenGraph image previews for viral social sharing.
- **Styling System:** [Tailwind CSS](https://tailwindcss.com/)
  - Custom design tokens matching the *Warm Kinetic Arcade* aesthetic.
- **Database & Authentication (Targeted for Integration):** [Supabase](https://supabase.com/)
  - **PostgreSQL Database:** Relational integrity with strict foreign keys and uniqueness constraints.
  - **Anonymous Authentication:** `supabase.auth.signInAnonymously()` provides instant guest sessions stored in secure cookies, with progressive linking to permanent accounts later.
  - **Row-Level Security (RLS):** Database-enforced spoiler prevention and privacy rules.
- **Hosting & Infrastructure:** [Vercel](https://vercel.com/) (Hobby Free Tier)
- **Icons & UI Primitives:** [Lucide React](https://lucide.dev/)
- **Testing Harness:** [Vitest](https://vitest.dev/) + React Testing Library + `jsdom`

---

## 3. Database Entity Model (Target Architecture)

```
┌────────────────┐          ┌────────────────┐
│     users      │1        *│ group_members  │*        1┌────────────────┐
│────────────────│──────────│────────────────│──────────│     groups     │
│ id (UUID, PK)  │          │ id (UUID, PK)  │          │────────────────│
│ display_name   │          │ group_id (FK)  │          │ id (UUID, PK)  │
│ avatar_key     │          │ user_id (FK)   │          │ name           │
│ is_guest       │          │ role           │          │ creator_id(FK) │
│ auth_user_id   │          │ joined_at      │          │ invite_code    │
│ created_at     │          └────────────────┘          │ status         │
└────────────────┘                                      │ created_at     │
         │1                                             └────────────────┘
         │                                                      │1
         │                                                      │
         │*                                                     │*
┌────────────────┐          ┌────────────────┐          ┌────────────────┐
│  submissions   │*        1│   challenges   │1        *│     scores     │
│────────────────│──────────│────────────────│──────────│────────────────│
│ id (UUID, PK)  │          │ id (UUID, PK)  │          │ id (UUID, PK)  │
│ challenge_id   │          │ group_id (FK)  │          │ group_id (FK)  │
│ user_id (FK)   │          │ game_type      │          │ challenge_id   │
│ content (JSONB)│          │ prompt         │          │ user_id (FK)   │
│ created_at     │          │ status         │          │ points         │
└────────────────┘          │ deadline_at    │          │ created_at     │
                            │ created_at     │          └────────────────┘
                            └────────────────┘
```

### Entity Specifications

1. **`users`**: Represents players. Guests receive an anonymous UUID and display name. Can be linked to an email/OAuth credential in the future without losing history.
2. **`groups`**: The persistent party room. Identified by an unguessable nanoid `invite_code` (e.g., `loop-7k9x2m`).
3. **`group_members`**: Join table mapping users to groups with roles (`creator` vs. `member`).
4. **`challenges`**: Individual game rounds within a group (e.g., `game_type: 'most_likely_to'`). Lifecycles: `draft` $\rightarrow$ `active` $\rightarrow$ `revealed` $\rightarrow$ `completed`. Stores category, tone, and review status metadata.
5. **`submissions`**: Player votes/answers. Enforces a `UNIQUE(challenge_id, user_id)` constraint to mathematically prevent double-voting.
6. **`scores`**: Point entries awarded per round, rolled up into group leaderboards.

---

## 4. Game Rules & Privacy Requirements

### Game 1: "Most Likely To" (Inaugural MVP Game)
- **Prompt:** A playful dilemma or superlative (e.g., *"Who is most likely to order takeout while food is actively cooking in the oven?"*).
- **Submission:** Each player in the group secretly casts their vote for one member of the group.
- **Asynchronous Phase:** Players can submit whenever they receive the ping/notification; the lobby shows who has voted without leaking votes.
- **Reveal Phase:** When everyone has voted (or creator clicks "Reveal"), results unfold card-by-card with dynamic animations and sound cues.
- **Scoring:** Players receive points based on popular votes and consensus matching.

### Privacy & Security Invariants
- **Spoiler Prevention via RLS:** While `challenges.status = 'active'`, no client can read submissions belonging to other players. Only when `challenges.status = 'revealed'` does the policy allow reading group submissions.
- **Secret Segregation:** The Supabase `service_role` key is strictly kept in server-side environment variables and never exposed to the client bundle. Only the public `anon` key is bundled with the frontend.
- **Invite Token Security:** Invite codes use cryptographically secure random alphanumeric tokens (nanoid) to eliminate enumeration vulnerabilities.
- **Input Sanitization:** User nicknames and custom challenge prompts are validated and sanitized on the server to prevent Cross-Site Scripting (XSS).

---

## 5. Mandatory Content Safety and Respect Requirements

FriendLoop must be a fun, inclusive social game that respects personal boundaries. These requirements apply to all curated questions, game prompts, translations, recommendations, future user-generated content, and shareable recaps.

### Prohibited content
- No religious topics, religious beliefs, religious identity, or religious comparisons.
- No political topics, political affiliation, political persuasion, or political comparisons.
- No insults, humiliation, bullying, harassment, hate speech, or discriminatory stereotypes.
- No attacks or ranking of players based on appearance, body, intelligence, income, social status, disability, or other personal characteristics.
- No prompts pressuring players to disclose secrets, intimate details, health information, trauma, family problems, relationship difficulties, or other sensitive personal information.
- No content that targets a player or protected group for ridicule.

### Permitted content
- Lighthearted everyday situations, hobbies, activities, entertainment, travel, food, sports, gaming, and other low-stakes interests.
- Positive, playful competition and achievements.
- Humour that does not depend on humiliating, stereotyping, or exposing someone.

### Content governance
1. Use a curated, reviewed question library for the MVP. Do not allow unrestricted custom prompts in the initial release.
2. Store review status and relevant category, tone, locale, language, and age-suitability metadata with each question.
3. Treat translations and locale adaptations as content that also requires review.
4. Provide a way to report inappropriate content and a mechanism to disable or remove reported questions.
5. Do not assume that a question is safe merely because it contains no prohibited keywords; assess its meaning, context, and likely impact.
6. Keep these requirements in the product roadmap and as explicit acceptance criteria for future content-related milestones.

> **Acceptance criterion:** No question may be published to the game library without passing the content review requirements above. If suitability is uncertain, exclude the question until it has been reviewed.

---

## 6. Visual Direction: "Warm Kinetic Arcade"

FriendLoop avoids the sterile look of SaaS dashboards and the juvenile look of cartoon toys:

- **Foundation Palette:** Deep Midnight Violet (`#0D0F17`) background with dark slate surface elevations (`#161926`) and luminous hairline borders (`#2A2F45`).
- **Primary Energy:** Radiant Sunset Coral (`#FF5376`) paired with Electric Violet (`#6366F1`).
- **Scoring & Delight:** Spring Citron (`#10B981`) and Bright Gold (`#F59E0B`) for score tallies, timers, and podium finishes.
- **Typography:** Bold, geometric modern sans for game titles and prompts; ultra-legible system typography for status and votes.
- **Mobile-First Layout:**
  - Thumb-friendly primary action buttons pinned to the lower viewport.
  - Bottom-sheet slide-up drawers for member lists and share menus.
  - Generous tap targets ($\ge 48\text{px}$) with tactile micro-bounce press feedback.

---

## 7. Milestone Implementation Plan

| Milestone | Scope & Deliverables | Acceptance Criteria |
| :--- | :--- | :--- |
| **M1: Foundation Only (Completed)** | Repository setup, Next.js 16 + React 19 + TypeScript + Tailwind v4, Vitest test suite, ESLint, Roadmap documentation, and verified mobile-first landing page. | Build, test, and lint scripts pass with 0 errors. Landing page renders cleanly across 320px–1440px with zero horizontal overflow. |
| **M2: Guest Auth & Group Invite** | Anonymous session management, group creation form, unique invite code generation (`/join/[code]`), and real-time member lobby. | Creator creates group; guest opens invite link on mobile, enters name, immediately appears in the room lobby. |
| **M3: "Most Likely To" Engine** | Curated & reviewed question library, secret voting screen, submission state tracking, and duplicate submission prevention. | Members cast secret votes. Database enforces uniqueness. All questions strictly meet Mandatory Content Safety Requirements. |
| **M4: Dramatic Reveal & Scoreboard** | Phase transition to `revealed`, animated card-by-card reveal sequence, point calculation, and group leaderboard. | Creator triggers reveal. Answers flip dramatically. Score tallies update in database and UI. |
| **M5: Viral Share & Polish** | Dynamic shareable recap card (OpenGraph/HTML preview), clipboard copy, deep links, empty states, and accessibility review. | Players can share an attractive, respectful recap card to WhatsApp/iMessage with a one-tap join link for external friends. |

---

## 8. Budget Constraints & Free Tier Guardrails

- **Hosting (Vercel Hobby):** Free tier includes unlimited deployments, 100GB bandwidth, and serverless compute well above MVP requirements.
- **Database (Supabase Free Tier):**
  - Includes 500 MB database storage (~50,000 game rounds).
  - Includes 50,000 monthly active users.
  - *Limitation Guardrail:* Free projects pause after 7 days of inactivity. Dev environment will use a light automated ping or simple reactivation protocol.
- **Zero Paid Commitments:** No paid AI APIs, no advertising SDKs, and no recurring subscriptions will be introduced during the MVP phase.

---

## 9. Development Workflow

- Run development server: `npm.cmd run dev`
- Run automated tests: `npm.cmd test`
- Run linting: `npm.cmd run lint`
- Build production bundle: `npm.cmd run build`
