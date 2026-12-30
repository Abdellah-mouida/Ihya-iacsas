<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# MCP Server Instructions & Operational Rules

This project integrates Model Context Protocol (MCP) servers to accelerate development, ensure accessibility, protect databases, and maintain clean asset states. Agents and developers must adhere strictly to the usage rules below.

## Server Directory & Guidelines

### 1. Neon MCP (`https://mcp.neon.tech/mcp`)
- **Purpose**: Serverless PostgreSQL branch, schema, compute, and query management on Neon.
- **When to Use**:
  - Inspecting schema, running migrations, analyzing slow queries on dev branches.
  - Creating isolated temporary branches for previewing schema migrations.
- **When NOT to Use**:
  - Direct execution of raw DDL/DML without specifying a dev or preview branch ID.
  - NEVER touch or execute destructive statements (`DROP`, `TRUNCATE`, bulk `DELETE`) against the production branch (`production` / `br-curly-snow-b2rlthfo`).
- **Core Rules**:
  - **ALWAYS use the development branch**: `dev` (`br-hidden-wind-b20jiqxp`, compute `ep-bold-queen-b2qojux5`).
  - Production database credentials (`ep-square-shape-b24sp3s3`) must NEVER be used for automated tests, development seeding, or testing scripts.
  - All test files and seed scripts MUST invoke `assertDevBranchDatabase()` from `tests/helpers/dev-guard.ts`.
  - Any destructive schema or data change must be explicitly confirmed by the user.

### 2. Context7 MCP (`https://mcp.context7.com/mcp`)
- **Purpose**: Fetch version-accurate, up-to-date documentation and code examples for external packages and frameworks.
- **When to Use**:
  - BEFORE writing or refactoring code involving external libraries (e.g. Next.js 16+, Prisma 6+, React 19, Tailwind v4, Motion, Lucide, Radix UI, NextAuth v5).
  - Verifying API contracts, deprecation notices, and migration paths.
- **When NOT to Use**:
  - Internal project architecture, internal utility functions, or debugging business logic.

### 3. Next.js DevTools MCP (`next-devtools-mcp`)
- **Purpose**: Runtime diagnostics, compilation error tracking, route discovery, and cache inspection directly from the running Next.js development server.
- **When to Use**:
  - Inspecting active route definitions, cache status, and compilation/hydration errors while `next dev` is active.
- **When NOT to Use**:
  - When the Next.js development server is not running or during static production builds.

### 4. Chrome DevTools MCP (`chrome-devtools-mcp`)
- **Purpose**: Real browser inspection, performance tracing, accessibility audits (Lighthouse), CSS inspection, and visual debugging.
- **When to Use**:
  - Running Lighthouse audits (accessibility, performance, SEO, best practices).
  - Profiling Core Web Vitals (LCP, CLS, INP) or inspecting computed styles and live DOM trees.
- **When NOT to Use**:
  - Automated continuous-integration end-to-end tests (use Playwright instead).
- **Core Rules**:
  - Must always run in `--isolated` mode with clean throwaway profiles to protect user credentials, cookies, and personal sessions.

### 5. Playwright MCP (`@playwright/mcp`) & Test Suite
- **Purpose**: Browser automation, form filling, user flows, accessibility scans (`@axe-core/playwright`), and regression testing across viewports and locales.
- **When to Use**:
  - Executing automated E2E test suites, verifying UI state, checking language toggling, responsive layouts, and WCAG AA accessibility compliance.
- **When NOT to Use**:
  - Static code inspection or tasks that do not require an active browser runtime.

### 6. Shadcn MCP (`shadcn@latest mcp`)
- **Purpose**: Component discovery, viewing implementation code, and registry inspection across configured UI registries.
- **When to Use**:
  - Searching for accessible UI primitives and design components across `@shadcn`, `@aceternity`, `@magicui`, and `@react-bits` configured in `components.json`.
- **When NOT to Use**:
  - Arbitrary package installation or editing files that already follow custom project designs.

### 7. Vercel MCP (`https://mcp.vercel.com`)
- **Purpose**: Inspecting deployments, preview URLs, domain configuration, and build logs on Vercel.
- **When to Use**:
  - Checking deployment status and production build logs.
- **When NOT to Use**:
  - Local dev actions or editing local source code.

### 8. Cloudinary MCP (`@cloudinary/asset-management-mcp`)
- **Purpose**: Cloudinary digital asset management, uploads, transformations, and tag management.
- **Policy**: **DISABLED BY DEFAULT** (`"enabled": false` in `opencode.json`).
- **Core Rules**:
  - Least privilege: scoped to `librarian` (read-only exploration).
  - Enable ONLY for specific, intentional asset management tasks, and disable immediately afterwards.
  - NEVER execute automated asset deletions. All cleanup audits must run in read-only report mode (`scripts/report-cloudinary-orphans.ts`).

### 9. Brevo MCP (`https://mcp.brevo.com/v1/brevo/mcp`)
- **Purpose**: Transactional email management, templates, campaign inspection, and delivery analytics.
- **Policy**: **DISABLED BY DEFAULT** (`"enabled": false` in `opencode.json`).
- **Core Rules**:
  - Enable ONLY when explicitly requested to work with email templates or campaigns, and disable immediately afterwards.
  - Never send unsolicited or unconfirmed bulk emails during automated tasks.

## Standing Rules for Ihyaa Web Platform

1. **No Flat Page Backgrounds**:
   - Every page and section must feature rich, layered visuals: radial/mesh gradients, subtle Islamic geometric textures/patterns, delicate glows, soft elevation shadows, and smooth fading edge masks. Never render a bare, flat, single-color background.
2. **Strict Semantic Theme Tokens**:
   - Colors must exclusively use semantic theme variables/classes (`bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, `border-border`, `bg-primary`, etc.).
   - NEVER hardcode arbitrary hex values, arbitrary RGBs, or hardcoded `text-white`/`text-black`/`bg-white`/`bg-black` that break custom themes or AMOLED dark mode.
3. **Glassmorphism + Islamic Elegance**:
   - Modern frosted glass surfaces (`backdrop-blur`, semi-transparent borders, subtle inner highlights) fused with refined Moroccan / Islamic architectural motifs.
   - Flawless bilingual support: full RTL (`dir="rtl"`) for Arabic and LTR (`dir="ltr"`) for English.
   - Ultra-responsive down to 320px mobile viewports without horizontal scrollbar leaks.
   - Full support for `prefers-reduced-motion` across all animations and transitions.
4. **Strict Role Authority**:
   - Every user who registers or authenticates (via credentials, email OTP, or Google OAuth) is granted the default `USER` role.
   - There are NO automatic admin paths, claim codes, first-user promotions, or environment-credential overrides.
   - Elevated roles (`ADMIN`, `MODERATOR`) can only be assigned by an authenticated administrator through the Admin Panel (`/admin/users`) or directly in the database.
   - Non-administrators cannot modify their own or any other user's role.
   - Critical protections remain strictly enforced: no self-demotion, the last remaining administrator cannot be demoted or deleted, and the database is the single authority for user roles.
5. **Zero Committed Plain-Text Credentials**:
   - Never commit secrets, passwords, or session tokens to git. Automated tests must exclusively use synthetic accounts (`@example.test`) with cryptographically secure random passwords generated at runtime. Auth state files must remain strictly gitignored.
6. **Bilingual Parity & Standard Components**:
   - Strict 100% key parity across `locales/ar.json` and `locales/en.json` (enforced via `npm run check:i18n`).
   - Official branding terminology: "Ihyaa Program" / "برنامج إحياء" across all copy.
   - Use standardized interactive elements: toast notification system, themed loader, accessible confirmation dialog, custom select dropdowns, and interactive image cropper.
7. **Design Tooling & Rigorous Multi-Viewport Verification**:
   - Leverage design registries (`@shadcn`, `@aceternity`, `@magicui`, `@react-bits`), Context7 documentation, and Playwright verification.
   - Capture and verify visual regressions at 360px, 768px, and 1440px viewports in both light/dark themes and Arabic/English locales.
8. **Mandatory 5-Layer Stacking Contract**:
   - Every page and visual section MUST establish an explicit local stacking context (`relative isolate overflow-hidden`).
   - Never use negative z-indexes (`-z-10`, `-z-20`, `-z-30`) inside elements with default stacking context because opaque parent backgrounds occlude them.
   - Use the strict 5-layer stacking contract:
     - Layer 0 (`z-0`): Base background fill / surface color (`bg-background`, `bg-card`).
     - Layer 1 (`z-[1]`): Photo / image layer (e.g. `next/image` cover, hero image, gallery photo).
     - Layer 2 (`z-[2]`): Texture layer (shared SVG `<Texture />` pattern with `pointer-events-none`).
     - Layer 3 (`z-[3]`): Vignette / gradient overlays (e.g. radial fades, top/bottom scrims with center transparency).
     - Layer 4 (`z-10`): Interactive content (typography, buttons, links, cards, forms).
9. **Active Nav Link LayoutId Highlighting**:
   - Navigation links in desktop navbar must utilize a single sliding layoutId pill indicator with Framer Motion (`layoutId="active-nav-pill"`).
   - Must set `aria-current="page"` on the active link and respect `prefers-reduced-motion` and RTL orientation.
10. **Theme Pattern Textures**:
   - Moroccan geometric patterns rendered via `PageTexture` must dynamically inherit theme accents via `--texture-color` (`var(--main)` by default) and `--texture-opacity` tokens.
   - Textures must never be occluded by flat or opaque radial background washes.
   - In dark and AMOLED modes, background fill must remain true black/deep night while the texture pattern renders subtly with sufficient contrast (standard deviation >= 0.3, luminance delta >= 2 in gutter strips).

## Ihyaa development rules

Full specification: `docs/dev-rules.md` (these rules override older instructions on conflict).

- **A1 SEO-first:** Check SEO before/after public route, nav, content, metadata, image, or sitemap edits; run `npm run seo:check` (one `<h1>`, ar/en metadata, canonical/`hreflang`, real `404`, JSON-LD, CLS `<= 0.01`).
- **A2 Professional commits:** Conventional commits (`feat: add activity filters`, `fix: resolve mobile navbar overflow`, `style: refine hero typography`, `refactor: simplify route metadata`, `perf: optimize image loading`, `chore: update dependencies`, `docs:`, `test:`, `build:`); optional short scope (`fix(chat): ...`); no `[NN-Tx]`/`[T3]` tags, no AI/tool attribution or `Co-authored-by` trailers; no `--no-verify`; map commits to todos only in `.agent/tasks/`.
- **A3 Design consistency:** Search `src/components`, `docs/reactbits.md`, and theme tokens before creating UI; reuse shared components (`SmoothImage`, `PhotoZoom`, toasts, glass cards), token colors (no hex), 4 themes (Amoled pure black), `320px` responsiveness, RTL/LTR parity, and record reused components in the task file.
- **A4 Security & privacy:** Every new route/action/endpoint needs auth, authorization/ownership, input validation, rate limiting, safe errors, and an unauthorized-access test; zero secrets, PII, or artifacts in commits/logs.
- **A5 Sub-agents & hardware:** Check `free -m`, `/proc/meminfo` (`MemAvailable`), and swap first; skip sub-agents if RAM use is ~70–80% or `<3GB` available; max 2 read-only sub-agents, never parallel with `next build` or Playwright; build with `NODE_OPTIONS="--max-old-space-size=2048"`; verify all findings yourself; use `.agent/REVIEWER.md` for PRs; run heavy/long tests on GitHub Actions, not local hardware (small quick checks only locally).
- **A6 Version management:** Mandatory **one bump per push** on `2.x.x` (`patch` for fixes/docs/tests/chore, `minor` for `feat`, no major without authorization), derived from `package.json` + `package-lock.json`; compare `origin/dev` and `origin/main` (highest base), no downgrade/tags/releases unless asked; run `npm run version:check` and `npm run version:bump -- patch|minor`; optional hook `.githooks/pre-push` (`git config core.hooksPath .githooks`).
- **A7 Context (DCP):** Write checkpoint to `.agent/STATE.md` (objective, original ordered todos, progress, findings, files, branch/commits, checks, next action) and compress proactively at **~220K tokens** (or **~65%** window; **280K** danger line) and before new independent tasks.
- **A8 Housekeeping:** Never permanently delete unclear/active files; move only verified obsolete non-core artifacts to gitignored/excluded `trash/` with `trash/MANIFEST.md`.
- **A9 Definition of done:** Conventional commits, `npm run seo:check` (when public content changes), design reuse, auth tests, `tsc`/`lint`/`check:i18n`, targeted tests, clean `git status`, version bumped + `npm run version:check`, and `.agent/STATE.md` + task file updated.

## Agent handoff protocol (strict)

1. Start by reading this file, `docs/dev-rules.md`, `.agent/STATE.md`, then only the active task file. Run `git status` and `git log -5`. If the tree is dirty, reconcile with `RESUME HERE`: continue that task or stash it with a reason and log the stash.
2. For a new instruction set, save its exact prompt in `.agent/prompts/`, split it into small verifiable todos in `.agent/tasks/`, update STATE, then begin.
3. Mark one todo `[~]` and update STATE before work. Implement, run relevant typecheck/lint/targeted tests (`npm run seo:check` when public surface changes) and UI screenshots when applicable, scan the diff for secrets, commit using clean conventional messages (`type(scope): message` — never `[NN-Tx]` or AI attribution), then mark `[x]` with the commit hash in the task file and update STATE. Never tick before commit and checks pass; one todo per commit. Push per completed task, with one version bump per push (`npm run version:bump -- patch|minor` + `npm run version:check`).
- After every test or visual check, delete screenshots, traces, reports and `test-results`; never commit them; keep findings as text in the task file.
4. Do not end with new uncommitted work. If interrupted mid-todo, make a `wip: ...` (or `wip(scope): ...`) commit and record remaining work and exact resume point in STATE. Preserve pre-existing user changes; never fold them into an unrelated commit.
5. Conserve context: search before reading, use line ranges, and avoid reading session exports, lockfiles, `graphify-out/`, or whole locale files unless necessary. Record useful findings in the task file. Write a checkpoint to `.agent/STATE.md` and compress proactively at ~220K tokens (~65% window; never wait until 280K).
6. Record failures and blockers in STATE and the task file. Never skip a todo silently, falsify a check, or remove a failing test.
7. On “handoff”, update STATE with the exact file, function, and next command before other work.
8. Keep `.agent/` ignored and secret-free. Check ignore rules and scan every diff before pushing. If push fails, record the unpushed commit count and keep the work committed locally.
9. Work on `dev`, or a user-named branch created from `dev`. Never push or merge to `main` without explicit instruction.
10. A task prompt overrides this file only for that task; record the override in its task file. Permanent rules in `docs/dev-rules.md` override older handoff rules on conflict. Resolve conflicts by checking git/code first, `.agent/` second, session export third, memory last.
11. Templates and examples are in `docs/agent-protocol.md`; read them only when creating a task set. Archive finished task files under `.agent/archive/` and add one line to `.agent/DONE.md`.


