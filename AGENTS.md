# TOIK Web — Agent Guidelines

## Overview

This is the public website for **Tønsberg og Omegn Ishockeyklubb (TOIK)**, a club site built with **Astro 7 + Vue 3 + Tailwind CSS 4**, backed by a **Strapi CMS**. The server renders on Node (standalone adapter) — not fully static — so editors see changes immediately via a Strapi webhook that purges the in-process TTL cache.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Astro 7 (server output, `@astrojs/node` standalone adapter) |
| UI | Astro components (`.astro`) + Vue 3 islands (`.vue`) |
| Styling | Tailwind CSS 4 via Vite plugin, custom design tokens in `src/styles/main.css` |
| CMS | Strapi (content fetched via REST at build/request time) |
| Cache | In-process TTL cache with tag-based purge via Strapi webhook (`src/lib/cache.ts`) |
| Icons           | Phosphor Icons (`@phosphor-icons/web`, CSS + custom element) |
| Package manager | pnpm (Node >= 22.12.0) |

## Project Structure

```
public/            # Static assets (favicon)
src/
  components/
    ArticleCard.astro      # News/article card (featured variant on front page)
    FixtureList.astro      # Upcoming / completed match list
    Grasrot.astro          # Norsk Tipping grasrot call-to-action
    LiveMatch.vue          # Live match score/stats island (Vue, polls Strapi)
    RichText.astro         # Strapi blocks rich-text renderer (recursive)
    SiteFooter.astro       # Multi-column footer with club links
    SiteHeader.astro       # Sticky header, hardcoded nav
    SponsorGrid.astro      # Tiered sponsor logo grid
  layouts/
    Base.astro             # Document shell, cache headers, metadata, OG tags
  lib/
    cache.ts               # TTL cache with tag purge (replaced by Redis if scaled)
    strapi.ts              # All Strapi API calls, media helpers, date formatters
  pages/
    index.astro            # Front page — hero, live match, fixtures, news, sponsors
    api/revalidate.ts      # POST webhook endpoint for Strapi cache purging
  styles/
    main.css               # Design tokens (brand, accent, ice), dark mode, prose
  types/
    strapi.ts              # Hand-written types for Strapi REST response shapes
```

## Commands

```bash
pnpm install          # Install dependencies
pnpm dev              # Start dev server (use `astro dev --background` per AGENTS.md)
pnpm build            # Production build to ./dist/
pnpm preview          # Preview production build locally
pnpm test             # Unit and data-layer regression tests
```

## Environment Variables

Copy `env.example` to `.env`. Required variables:

| Variable | Purpose |
|----------|---------|
| `PUBLIC_STRAPI_URL` | Strapi public URL (browser-facing, for media & LiveMatch island) |
| `STRAPI_INTERNAL_URL` | Strapi internal URL (server-side, stays on host in Coolify) |
| `PUBLIC_SITE_URL` | Site's own public URL (canonical links, sitemap, OG) |
| `REVALIDATE_SECRET` | Shared secret for Strapi webhook auth (generate with `openssl rand -hex 32`) |
| `PUBLIC_FEATURED_TEAM_SLUG` | Team slug for front-page fixtures (default: `"a-lag"`) |

## Architecture Notes

### Caching Strategy

- **In-process cache** (`src/lib/cache.ts`): Every Strapi GET call goes through `cached(key, ttl, tags, produce)`. TTLs are tuned per content type (articles 5 min, teams 30 min, sponsors 60 min, fixtures 2 min).
- **Edge cache**: `Base.astro` sets `Cache-Control: public, max-age=0, s-maxage=<N>, stale-while-revalidate=<4N>`. Cloudflare serves stale-while-revalidate on top.
- **Webhook purge**: When an editor publishes in Strapi, a webhook fires `POST /api/revalidate`. The endpoint authenticates via `x-revalidate-secret` and purges affected cache tags. Unknown models (single types) clear everything.
- **Fail-open**: If a Strapi call fails, stale cached data is served rather than showing an error page.

### Server vs Client

- All Strapi calls happen on the server in Astro frontmatter. The browser never calls Strapi directly.
- The **one exception** is `LiveMatch.vue`, a Vue island that polls Strapi from the client for live scores and statistics. It receives `PUBLIC_STRAPI_URL` as a prop.
- The site ships zero JavaScript except for the LiveMatch island.

### Design Tokens

All colors are defined in `src/styles/main.css` as CSS custom properties:

- `--color-brand-*` — Navy ramp (primary brand color)
- `--color-accent-*` — Rink red ramp (scores, CTAs, live state)
- `--color-ice-*` — Cool neutrals (surfaces, text, lines)
- Semantic tokens (`--color-surface`, `--color-ink`, `--color-line`) derive from the ramps

Dark mode is supported via `prefers-color-scheme: dark` and `data-theme="dark"`.

### Icons

All icons use [Phosphor Icons](https://phosphoricons.com/) via `@phosphor-icons/web` (`v2.x`). The package ships per-weight CSS files that register `<i class="ph ph-...">` elements — no JS components needed, works in `.astro` and `.vue` files alike. All weight stylesheets are imported once in `Base.astro`.

**Usage (`.astro` or `.vue`):**

```astro
<i class="ph ph-home w-5 h-5" />
<i class="ph ph-list w-6 h-6" />           <!-- burger menu -->
<i class="ph ph-moon w-5 h-5 dark:hidden" />
<i class="ph ph-sun w-5 h-5 hidden dark:block" />
```

For filled icons: `<i class="ph-fill ph-home w-5 h-5" />`.

**Weight variants:** `thin`, `light`, `regular` (default), `bold`, `duotone`, `fill`. Use `weight="fill"` for filled/rounded glyphs. CSS classes follow the weight naming convention (`ph-thin`, `ph-bold`, etc.).

**Size:** Control via Tailwind utility classes (`w-5 h-5`, `size-6`, etc.) — icons are SVGs that fill their container.

**Color:** Inherit from `currentColor` by default; override with Tailwind color utilities (e.g., `text-accent-500`, `text-brand-300`). Icons adapt to dark mode automatically since they inherit current color.

**Social brand icons** (`@phosphor-icons/web` does not include these) remain hand-crafted as raw SVG path data in `src/lib/phosphor-icons.ts`, used by `SiteFooter.astro`. Do **not** add new social brands there — use the CSS approach for all standard Phosphor icons.

**Rules:**
- Use Phosphor Icons for all new icons. No inline SVGs or other icon libraries.
- Prefer `weight="regular"` for navigation/interface, `weight="bold"` or `weight="fill"` for highlighted states.
- Keep icon sizes consistent: 16–24px (`size-4` to `size-6`) in navs/buttons, up to 32px (`size-8`) in hero/empty states.

### Content Models (Strapi)

The front end expects these Strapi content types:

| Type | Description | Key Fields |
|------|-------------|------------|
| `article` | News, match reports, announcements | title, slug, publishDate, excerpt, cover, body, section, category, team |
| `team` | Hockey teams (youth, senior, etc.) | name, slug, photo, category, players[] |
| `player` | Individual players | name, number, position, photo, team |
| `sponsor` | Club sponsors | name, logo, tier (hoved/partner/stotte), activeFrom, activeTo |
| `page` | Static pages (klubben/*) | title, slug, body, parent, children |
| `forside` (single) | Front page hero content | title, text, image |
| `klubb` (single) | Club info (org number, email, address) | orgNumber, email, address |

Match data comes from custom Strapi endpoints, not a standard content type:

- `/api/matches` — upcoming/completed fixtures.
- `/api/matches/live` — current phase, score, countdown, and live/post-game stats.
- `/api/matches/:matchId/stats` — completed-match stats with required `homeTeamId` and `awayTeamId` query parameters.

`getMatchStats()` calls `/api/matches/:matchId/stats` (including the `/api` prefix). `LiveMatch.vue` polls every 5 seconds during live play and every 15 seconds otherwise. The canonical response contracts and upstream data flow are in [`../docs/match-api.md`](../docs/match-api.md); keep that document synchronized with API changes.

### Page Routes

| Route | Source | Notes |
|-------|--------|-------|
| `/` | `index.astro` | Front page — hero, live match, fixtures, news, sponsors |
| `/nyheter` | `nyheter.astro` | Article listing |
| `/nyheter/[slug]` | `nyheter/[slug].astro` | Single article |
| `/lag` | `lag.astro` | Team listing |
| `/lag/[slug]` | `lag/[slug].astro` | Single team with players |
| `/kamper` | `kamper.astro` | Fixtures/results |
| `/klubben/[slug]` | `klubben/[slug].astro` | Static pages (styre, historie, etc.) |
| `/sponsorer` | `sponsorer.astro` | Sponsor listing |
| `/kontakt` | `kontakt.astro` | Contact page |
| `/varsle` | `varsle.astro` | Alert/notification banner — uses POST revalidate for updates |

Routes map directly from `src/pages/` file paths (Astro conventions). No other dynamic routes exist.

## Coding Conventions

- **No comments unless necessary.** The codebase is intentionally self-documenting.
- **Type safety is hand-written.** Types in `src/types/strapi.ts` describe the REST API response shape, not Strapi's admin schema. Keep them in sync with the CMS.
- **Defensive rendering.** Front page sections use `Promise.allSettled` so one failing source doesn't break the whole page.
- **No CMS-driven navigation.** The header nav is hardcoded in `SiteHeader.astro`. Move it to a single type later if the board wants control.
- **Norwegian locale.** All dates use `nb-NO` locale with `Europe/Oslo` timezone.
- **Components are single-purpose.** Each component handles one UI element. Composition happens in pages.

## Deployment

Built with Docker (multi-stage). Requires `PUBLIC_STRAPI_URL` and `PUBLIC_SITE_URL` as build args. Runs on port 4321. Health check hits `/`.

Deployed behind Cloudflare for edge caching. The Coolify internal network routes server-to-Strapi traffic without leaving the host.

Coolify deploys automatically, for this repo and for Strapi (ToikStrapiCms):

| Environment | Front end | Strapi |
|---|---|---|
| Production (push to `main`) | https://toik-astro.bking.no | https://toik-strapi.bking.no |
| Pull request `#<id>` | `https://toik-astro-pr-<id>.bking.no` | `https://toik-strapi-pr-<id>.bking.no` |

Every push to `main` goes live, so merge only what is ready. Test changes on the PR preview first. Run the contract check against any environment with `node scripts/check-contract.mjs --strapi <strapi-url>`.

When a change touches both repos, deploy Strapi first. If the FE goes first, it queries fields the old Strapi rejects (400).

## Current Site

Reference: https://toik.no — use for layout/content inspiration. The site is in Norwegian (bokmål).
