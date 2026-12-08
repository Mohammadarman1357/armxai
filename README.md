# Armx AI — Always Ready to Help.

Armx AI is a full-stack personal AI SaaS platform created and developed by **Mohammad Arman**, powered on the server side by the official `@google/genai` SDK. It delivers streaming multi-turn chat, server-validated agent tool execution, Google Search grounding, multimodal document intelligence, an executive writing studio, a structured AI task planner, user-controlled AI memory, usage telemetry, and an isolated Super Admin governance workspace.

## Architecture Overview

- **Frontend**: React 19, Vite, Tailwind CSS v4, Motion, Lucide Icons, Sonner, React Markdown + `highlight.js` — written strictly in pure JavaScript and JSX (`.js` / `.jsx`).
- **Backend**: Express (`server.js`) serving `/api/*` endpoints and the Vite/built SPA on port `3000`.
- **AI Engine**: Server-side `@google/genai` integration supporting **Armx Core** (`gemini-4-hydrogen`) and **Armx Fast** (`gemini-3.1-flash-lite`), Server-Sent Events (SSE) streaming, `ThinkingLevel` configuration, Google Search grounding, and schema-validated function calling.
- **Database**: Dual persistence layer (`src/server/db/`):
  - **MongoDB Atlas** automatically when `MONGODB_URI` is configured.
  - **Local SQLite (`node:sqlite`)** stored in `.data/nexus.db` out of the box when `MONGODB_URI` is omitted.
- **Authentication & RBAC**:
  - Two strict roles: `admin` (Super Admin) and `user` (General User).
  - Public registration always creates `user` accounts (`role` cannot be escalated via signup).
  - `scrypt` password hashing with per-user salts, cryptographic session tokens (`sha256` hashed in DB) via `HttpOnly` cookies + `Bearer` headers, CSRF origin verification, rate limiting, Zod validation, and immutable admin audit logs.

## Environment Configuration

Copy `.env.example` to `.env` (or configure secrets in your hosting environment):

```env
GEMINI_API_KEY="your-google-gemini-api-key"
APP_URL="https://armxai.vercel.app"
MONGODB_URI=""
AUTH_SECRET=""
ADMIN_EMAIL="armantshirtdesign@gmail.com"
ADMIN_INITIAL_PASSWORD=""
```

### 1. Google Gemini API Setup
1. Obtain a Gemini API key from Google AI Studio.
2. Set `GEMINI_API_KEY` in your server environment (never prefix with `VITE_`).

### 2. Super Admin Bootstrap
- **Environment Provisioning**: Set `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD` (minimum 10 characters) before starting the server to idempotently create the Super Admin account on startup.
- **One-Time Claim Flow**: If `ADMIN_INITIAL_PASSWORD` is left blank and zero admins exist in the database, a one-time **Claim Super Admin** panel is available on `/signin` and locks automatically once the first administrator is created.

### 3. Database Setup (MongoDB Atlas or Local SQLite)
- **Zero-Config Local Mode**: Leave `MONGODB_URI` blank. Armx AI initializes `.data/nexus.db` automatically on startup.
- **MongoDB Atlas Mode**: Set `MONGODB_URI="mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority"`. Armx AI automatically creates required indexes in the `nexus_ai` database.

## Workspaces & Routes

- **Public Site**: `/`, `/features`, `/pricing`, `/about`, `/signin`, `/signup`
- **User Workspace (`/dashboard/*`)**: Overview, AI Chat, AI Agents, Writing Studio, Documents, Task Planner, History, Saved Items, AI Memory (`/dashboard/memory`), Usage, Settings, and Profile (`/dashboard/profile`)
- **Super Admin Workspace (`/admin/*`)**: Strictly guarded by server-side `requireAdmin` middleware and client-side `AdminRoute` — Overview, User Management, AI Agents, AI Configuration, Conversation Moderation & Reports, Documents, Analytics, Platform Settings, Announcements, Audit Logs, and Admin Profile.

## Local Development & Verification

```bash
npm install
npm run dev
```

- `npm run lint` verifies pure JS/JSX compliance (no `.ts`/`.tsx` files or TypeScript syntax).
- `npm run build` compiles the production SPA bundle into `dist/`.
- `npm run start` launches `server.js` serving API routes and static `dist/` assets on port `3000`.
