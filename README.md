# FriendLoop

> **FriendLoop** is a mobile-first social party game for friend groups. Create a group, invite friends through a link, play asynchronous social challenges, reveal results dramatically, and share recaps.

---

## Prerequisites

- **Node.js**: v20+ (developed and verified on Node.js v24.21.0)
- **npm**: v10+ (tested with npm 11.19.0)
- **Git**: v2.30+

*Note for Windows users:* In PowerShell, if script execution policies restrict `npm.ps1`, invoke npm scripts using `npm.cmd` and `npx.cmd`.

---

## Installation

Clone the repository and install dependencies:

```bash
# In Windows PowerShell:
npm.cmd install

# In macOS / Linux / Bash:
npm install
```

---

## Local Development

Start the local Next.js development server:

```bash
# In Windows PowerShell:
npm.cmd run dev

# In macOS / Linux / Bash:
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to view the application.

---

## Available Checks & Scripts

| Command | Description |
| :--- | :--- |
| `npm.cmd run dev` | Starts local Next.js development server |
| `npm.cmd run build` | Builds the production bundle and runs Next.js type-checking |
| `npm.cmd test` | Runs the Vitest test suite |
| `npm.cmd run test:watch` | Runs Vitest in interactive watch mode |
| `npm.cmd run lint` | Runs ESLint analysis across the codebase |

---

## Architecture, Roadmap & Setup

- **Architecture & Roadmap:** See [README_FriendLoop_Roadmap.md](./README_FriendLoop_Roadmap.md) for entity diagrams, security requirements, and milestones.
- **Supabase Setup & Database Migrations:** See [docs/SUPABASE_SETUP.md](./docs/SUPABASE_SETUP.md) for step-by-step instructions on setting up your free Supabase project, enabling Anonymous Auth, and applying migrations.
