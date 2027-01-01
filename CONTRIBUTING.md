# Contributing to Sol y Cerveza

Thanks for helping. Sol y Cerveza is a small, single-maintainer project, so the most useful contributions are focused ones: a wrong terrace fixed, a clear bug report, a small PR that does one thing. By taking part you agree to follow the [code of conduct](CODE_OF_CONDUCT.md).

## Ways to help

| You want to…                               | Do this                                                                                                                                                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fix a venue, a terrace, a price or the sun | No GitHub needed: in [the app](https://isroma.github.io/sol-y-cerveza/), open the venue and use **Sugerir un cambio**, or add a missing bar with **¿Falta un bar? Añádelo**. The owner reviews it.                                             |
| Report a bug                               | Open a [bug report](https://github.com/isroma/sol-y-cerveza/issues/new?template=bug.yml). For a wrong sun or shade, say the venue, the day and time, and what you saw.                                                                         |
| Suggest a feature                          | Read [Product decisions](AGENTS.md#product-decisions-owner-2026-11-23) first (some ideas are settled or parked), then open a [feature request](https://github.com/isroma/sol-y-cerveza/issues/new?template=feature.yml).                       |
| Write code or docs                         | Pick an issue, ideally one labelled [`good first issue`](https://github.com/isroma/sol-y-cerveza/labels/good%20first%20issue) or [`help wanted`](https://github.com/isroma/sol-y-cerveza/labels/help%20wanted), and follow the workflow below. |
| Report a security problem                  | Privately, as [SECURITY.md](SECURITY.md) says. Never in a public issue.                                                                                                                                                                        |

## Set up

You need Node 26 (see `.nvmrc`) and [uv](https://docs.astral.sh/uv/) for the Python pipeline.

```bash
git clone https://github.com/isroma/sol-y-cerveza.git
cd sol-y-cerveza/web && npm ci && npm run dev   # the app on http://localhost:5173
```

That is enough for most web changes: the app runs on the committed data, with no API. The [development guide](docs/development.md) covers the rest: a local API, the admin, owner mode and the browser tests.

How the parts fit together: [README, "How it works"](README.md#how-it-works), the [architecture decision](docs/adr/0001-architecture.md) and the [data contract](docs/data-contract.md).

| Folder      | What it is                                                        | Guide                                     |
| ----------- | ----------------------------------------------------------------- | ----------------------------------------- |
| `web/`      | The app (Vite, React, TypeScript, MapLibre GL JS)                 | [Design standards](docs/design/README.md) |
| `pipeline/` | The offline data build: venues, terraces, LiDAR horizons (Python) | [Pipeline](docs/pipeline.md)              |
| `api/`      | Prices, suggestions and reports (Cloudflare Worker + D1)          | [API](api/README.md)                      |
| `ads/`      | The kit that makes the clay stop-motion ads (Blender, Python)     | [Ad kit](ads/README.md)                   |
| `docs/`     | Guides, architecture decisions (ADRs), research                   | [Operations](docs/operations.md)          |

## Workflow

1. **Start from an issue.** If none exists, open one. If the requirements are unclear, ask on the issue before writing code.
2. **Branch** from an up-to-date `main`, named `<type>/<issue>-<short-name>`, for example `fix/123-card-price`.
3. **Keep the PR to one logical change.** Two fixes are two PRs.
4. **Title the PR as a [Conventional Commit](https://www.conventionalcommits.org/)**, at most 72 characters: `type(scope): description`. PRs are squash-merged, so the title becomes the commit on `main`.
   - Types: `feat`, `fix`, `test`, `refactor`, `chore`, `docs`, `ci`, `style`, `perf`.
   - Scopes: `web`, `pipeline`, `mobile`, `data`, `ci` (or none).
5. **Run the checks** before pushing (next section), and fill in the PR template. Tick only the checks you actually ran, and write `Closes #<issue>`.
6. **Review.** CI must pass (`ci-ok`, the PR title check and CodeQL). The maintainer reviews contributors' PRs; please be patient, it's a side project.

`main` is protected: never push to it, never force-push a shared branch, never skip hooks with `--no-verify`.

## Checks

`scripts/check.sh` runs the same commands as CI:

```bash
scripts/check.sh              # web, api and pipeline
scripts/check.sh web          # only one: web, api, pipeline or e2e
scripts/check.sh e2e          # browser tests; run them when you touch the map, the layout or the venue card
```

- **web:** Prettier, oxlint, Vitest, TypeScript and a production build.
- **api:** the same, plus a dry-run build and every D1 migration on a fresh local database.
- **pipeline:** Ruff (format and lint), mypy (strict) and pytest.
- **e2e:** Playwright on a real map in Chromium, at phone and desktop size, with stubbed data and no network.

Add or update tests with your change: tests sit next to the code (`foo.ts` → `foo.test.ts`, Python in `pipeline/tests/`).

## Conventions

- **Language:** code, comments, docs, commits, issues and PRs are in English. The app's interface is in Spanish.
- **Design:** follow the [design standards](docs/design/README.md) and their tokens; don't invent new colours. Phone and desktop move together: every UI change works at both widths (desktop is 900 px and up), and any deliberate difference is written down in the standards.
- **Screenshots:** a PR that changes how the app looks carries before and after screenshots at desktop and phone width in its "Screenshots" section.
- **TypeScript:** `strict`, no `any`, avoid `as`; validate external data with zod at the boundary (the app imports `zod/mini`); named exports; no `console.log`.
- **Python:** type hints everywhere (mypy strict), absolute imports, no bare `except`, deterministic output. Network calls only in fetch stages, cached in `pipeline/.cache/`; tests never call live APIs.
- **Complexity limits** (lint-enforced): a function's complexity at most 10, nesting at most 3, at most 3 parameters (pass an object), at most 80 lines, no nested ternaries; Ruff's `C901` and `PLR09xx` for Python. Files that broke them before the rules came in are listed in `web/.oxlintrc.json` and `pipeline/pyproject.toml`: when you work in one, simplify it and take it off the list. Never add a file to it.
- **Decisions:** a change to what the app claims (how sun is computed, how prices are trusted, what data is kept) gets an [ADR](docs/adr/) first.
- **Privacy:** if your change alters what the app stores or sends, what the API keeps, or which providers it loads, update the privacy page, [`web/public/privacidad.html`](web/public/privacidad.html), in the same PR.

## Data and licensing

- Never add data from sources whose terms forbid storing or redistributing it (for example Google Maps, Google Places or Street View). Every source is credited; see the README's [data sources](README.md#credits-and-license) and [docs/adr/](docs/adr/).
- Never commit secrets (`.env.local`, `.dev.vars`), rasters or raw downloads.
- **Your contributions are licensed as the project is:** code under [MIT](LICENSE); data under the [ODbL](https://opendatacommons.org/licenses/odbl/) where it contains OpenStreetMap data.

## For AI agents

Most changes here are made by AI coding agents. [AGENTS.md](AGENTS.md) is their full guide (architecture, invariants, workflow, quality gates); this page is the same rules for people, and where the two ever differ, AGENTS.md wins. Agents working for the owner also (from a fork you can do neither: the maintainer merges, and screenshots go in the PR description):

- enable auto-merge on their PRs (`gh pr merge <n> --auto --squash`), so a PR merges once its checks pass;
- since they can't upload images through the GitHub web UI, commit screenshots to the `pr-screenshots` branch under `<issue>/` (`before-desktop.png`, `after-phone.png`, …) and link them from `https://raw.githubusercontent.com/isroma/sol-y-cerveza/pr-screenshots/<issue>/`.

## Getting help

Ask on the issue you're working on, or open one with your question. For anything private (a conduct problem, a security report), see the [code of conduct](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md).
