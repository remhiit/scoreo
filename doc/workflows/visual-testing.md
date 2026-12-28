# Visual regression testing

The repo has **three test suites**, and they answer different questions.

| Suite                        | Runner                          | Asks                                    | Command                        |
| ---------------------------- | ------------------------------- | --------------------------------------- | ------------------------------ |
| Behaviour (unit + component) | Vitest + Testing Library, jsdom | "Does the right thing happen?"          | `pnpm test`                    |
| End to end                   | Playwright + Chromium           | "Does the flow still work?"             | `pnpm --filter scoreo test:e2e` |
| Visual regression            | Playwright + Chromium           | "Does it still *look* right?"           | `pnpm --filter scoreo test:visual` |

jsdom computes no layout and paints no pixels, so a broken flex direction, a
player row that stops truncating, or a dark-mode token that turns unreadable all
pass the behaviour suite untouched. This is a phone-first PWA used at the table,
so those are exactly the regressions that matter. The visual suite renders the
**production build** in a real browser at fixed viewports and compares the result
against committed PNG baselines.

## What it covers

Two things, each in its own spec family: the **scoring modules inside Scoreo**,
and the **design system**, through its catalog.

### The modules

The suite lives in the host, `apps/scoreo/tests/visual/`, and photographs a
**scoring module inside Scoreo** — on the host's own `#/module/…` route, which
renders full-screen with no host chrome (the `ScreenTemplate` header is skipped, see
ADR-0034, [`doc/adr/0034-immersive-module-grid.md`](../adr/0034-immersive-module-grid.md)). That is what a
player actually sees.

It is the only guard of its kind, and it exists because a module's screen is the
one part of the app whose look nothing else checks: the e2e specs assert
behaviour, and a module keeps a stylesheet of its own that the host knows nothing
about. **Every registered module belongs here** — Torī Valley, 1000 Sabords, Skyjo and Flip 7
each have their spec. Scoping protects the host from the module — never the module from the
host, whose generic rules (`.card`, `.empty`…) land on the module's markup like
any other. This suite is where that shows up.

### The design system, through its catalog

`tests/visual/catalog.visual.spec.ts` photographs the production build of the
design-system catalog (`apps/catalog/dist/`, see
[`design-catalog.md`](design-catalog.md)): one baseline per **layer page** —
Tokens, Atomes, Molécules, Organismes, Templates — in **Latte** and in **Mocha**,
on both projects (phone and desktop), so 20 PNGs. Every component sits there in a
fixed state with fixed data, so a change to a token or to a component's CSS that
moves a pixel fails here, in the theme where it moved, before it reaches a screen.

- **The theme is pinned by the URL**, `?flavor=<flavor>&accent=mauve#<layer>`:
  `apps/catalog/src/shell/Catalog.tsx` reads it at start-up, ahead of the
  remembered theme and of `prefers-color-scheme`, so neither the storage nor
  the machine can move a baseline. Only the default accent, mauve, is
  photographed.
- **Only the page's content is captured** (`main.cat-main`), not the catalog's
  chrome: its navigation counts the screens and the mockups, and a new mockup
  would otherwise rewrite every baseline without the design system having moved.
- **No pixel may move** (`maxDiffPixels: 0` on these captures). The suite's 0.1%
  is a few thousand pixels on a layer page that runs to millions, enough to
  swallow a radius token changed on every card; the container renders the
  catalog identically from run to run, so there is nothing to absorb.
- The Écrans page (the host's screens) and the Maquettes page are not
  photographed here.

## Layout

```
apps/scoreo/
  playwright.visual.config.ts        Projects (phone / desktop), determinism settings, preview servers (app, catalog)
  scripts/visual-in-container.sh     Runs the suite in the same image CI uses
  tests/visual/
    support/app.ts                   openApp() seeding helper, expectScreenshot(), route builders
    support/fixtures.ts              Fixed players, game type and match, typed against Scoreo's models
    support/catalog.ts               The catalog's port, its layer pages and their pinned-theme URLs
    *Module.visual.spec.ts           One file per module
    catalog.visual.spec.ts           The design-system catalog's layer pages
    *-snapshots/                     The committed baselines (one PNG per test per project)
```

## Running

```bash
pnpm --filter scoreo build                        # the suite screenshots dist/, so build first
pnpm --filter @scoreboards/catalog build          # ...and the catalog's apps/catalog/dist/
pnpm --filter scoreo test:visual                  # verify against the baselines
pnpm --filter scoreo test:visual:update           # re-record them
pnpm --filter scoreo test:visual:container        # verify inside the CI container image (see below)
```

`test:visual` starts both `vite preview` servers itself (the app on 4183, the
catalog on 4184); you do not need a server running, but both builds must exist.

The first run on a fresh checkout needs the browser binary once:

```bash
pnpm --filter scoreo exec playwright install chromium
```

## The one rule about baselines

**Baselines are recorded in a container, never on your own machine.**

Font hinting and rasterisation differ between distributions. A PNG recorded on
Fedora, or on macOS, differs from the same page rendered on CI's Ubuntu by
thousands of subpixels — enough to fail every comparison forever. So:

```bash
pnpm --filter scoreo build
pnpm --filter @scoreboards/catalog build
pnpm --filter scoreo test:visual:container --update-snapshots   # record
pnpm --filter scoreo test:visual:container                      # verify exactly as CI will
```

`apps/scoreo/scripts/visual-in-container.sh` runs
`mcr.microsoft.com/playwright:v<version>-noble` under podman or docker, deriving
`<version>` from the `@playwright/test` entry in `apps/scoreo/package.json` so the
image can never drift from the library. CI runs its job in that same image: the
`playwright-version` job of `ci.yml` reads the same entry and hands the version to
the `visual` job, so no workflow file needs editing when Playwright moves.

Running `test:visual` directly on your machine is still useful — it catches "the
screen doesn't render at all" instantly — but the diffs it reports against
container-recorded baselines are meaningless. Do not commit what it records.

## Reading a failure

A failed comparison writes three PNGs to `apps/scoreo/test-results/<test>/`:
`*-expected.png` (the baseline), `*-actual.png` (what rendered now), and
`*-diff.png` (the disagreeing pixels in magenta). CI uploads the HTML report as
the `playwright-report` artifact on failure; open `index.html` from it to page
through them side by side.

Then decide which of two things happened:

- **A regression** — fix the code; the baseline was right.
- **An intended change** — re-record with `test:visual:container --update-snapshots`
  and commit the new PNGs *in the same commit as the change that caused them*, so
  the diff shows cause and effect together.

A PR that only updates baselines, with no explanation of the visual change, is a
review flag.

## When Playwright is upgraded

Dependabot opens a PR of its own for `@playwright/test`, outside the
`npm-version-updates` group (`.github/dependabot.yml`): a new version brings a new
Chromium, which can render the same page differently, and that must not hold back
the other dependencies. CI's image follows the version in that PR by itself.

- **`visual` is green**: the rendering did not move, there is nothing to do.
- **`visual` fails on comparisons**: on the PR's branch, run `pnpm install`, build the
  app and the catalog, re-record with
  `pnpm --filter scoreo test:visual:container --update-snapshots`, check that the
  differences come from the browser and not from a regression, and commit the PNGs
  on that same PR.
- **`visual` fails while starting its container**: the image of that version is not
  published yet. Re-run the job once it is.
- **`playwright-version` fails** (`visual` is then skipped): the `@playwright/test`
  entry in `apps/scoreo/package.json` is not `x.y.z` with an optional `^` or `~`.

A security update of Playwright stays in `npm-security-updates`; the image follows
it the same way.

## What keeps the screenshots deterministic

Pixel comparison is unforgiving, so every source of run-to-run variance is pinned:

| Source of drift              | How it is pinned                                                              |
| ---------------------------- | ----------------------------------------------------------------------------- |
| Font rendering               | Baselines recorded in the CI container image (above)                          |
| Locale-formatted dates       | `locale: 'en-GB'` and `timezoneId: 'UTC'` in `playwright.visual.config.ts`     |
| Match dates                  | `fixtures.ts` hardcodes `date` — nothing derives from `Date.now()`            |
| Translated labels            | `openApp()` seeds `scoreo_lang`, defaulting to `en`                           |
| The host's own theme         | `openApp()` seeds `scoreo_flavor`/`scoreo_accent`, which would otherwise follow the machine's colour scheme |
| Ids                          | Fixtures use fixed ids, never the app's id generator                          |
| CSS animations, text caret   | `animations: 'disabled'`, `caret: 'hide'` in the `expect` defaults             |
| Colour scheme                | `colorScheme: 'light'` by default; dark is its own opt-in describe block       |
| Leftover state between tests | Each test seeds `localStorage` from scratch via `page.addInitScript`           |

Three consequences worth knowing:

- **Screens are reached by hash route, not by clicking through the app.** A
  broken Home screen fails one baseline instead of cascading through the suite.
  The route builder in `support/app.ts` mirrors `src/ui/navigation/hash.ts`.
- **A match id must be a real UUID.** `migrateMatches` rewrites any other id on
  the first read, and a renamed match is one the module route can no longer find
  — the module then opens an empty grid that looks perfectly plausible. Specs
  wait on the *exact* restored total for the same reason.
- **The viewports are tall on purpose.** Scoreo scrolls its content inside the
  shell rather than the document, so a full-page capture at a real device height
  would hold nothing but the first screenful. Each project keeps its target's
  width — which is what drives every breakpoint — and takes whatever height the
  tallest screen needs.

`maxDiffPixelRatio` is `0.001` — a few hundred pixels on a phone screenshot.
Enough to absorb a stray antialiased edge, far too little to hide a layout shift.

## Adding a module

1. Add `tests/visual/<module>.visual.spec.ts`, seeding only the state it needs:
   the players, a `GameType` carrying the module's `moduleId`, and — for the
   reopen case — a match whose `moduleData` the module can read back.
2. Wait on a screen-specific locator via `expectScreenshot(page, locator, name)` —
   never screenshot on a bare `goto`, or you race the first render.
3. Record the baselines in the container, and commit the PNGs with the spec.

## Scope

Chromium only, two viewport widths (phone 412, desktop 1280). More browsers would
multiply the committed PNGs for little signal on a phone-first PWA. These specs
assert **pixels only** — behaviour, reducers and use cases stay in the Vitest and
e2e suites. See [`apps/scoreo/e2e/README.md`](../../apps/scoreo/e2e/README.md) for the e2e suite.
