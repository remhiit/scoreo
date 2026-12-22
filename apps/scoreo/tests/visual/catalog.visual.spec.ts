import { expect, test } from '@playwright/test'
import { CATALOG_LAYERS, catalogPage, type CatalogFlavor } from './support/catalog'

/**
 * The design system photographed where every component sits in a fixed state:
 * the catalog's layer pages, built (`apps/catalog/dist/`), one baseline per
 * layer, in Latte and in Mocha, on both projects. A change to a token or to a
 * component's CSS that moves a pixel fails here, before it reaches a screen.
 *
 * Only each page's content (`<main>`) is captured — the catalog's own chrome
 * (theme bar, navigation) is tooling, and its counts move with every mockup.
 *
 * The catalog's other pages are not here: Écrans runs the app itself and will
 * be photographed with the host's screens, Maquettes is transient by design.
 */

const FLAVORS: CatalogFlavor[] = ['latte', 'mocha']

for (const flavor of FLAVORS) {
  test.describe(`Design-system catalog, ${flavor}`, () => {
    for (const layer of CATALOG_LAYERS) {
      test(`the ${layer.id} page`, async ({ page }) => {
        await page.goto(catalogPage(layer.id, flavor))
        // The layer's own heading and the pinned theme, or the capture would
        // bless an overview page or a theme the machine picked.
        await expect(page.getByRole('heading', { level: 1, name: layer.title })).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('data-theme', flavor)
        // The page's own content, not the catalog's chrome around it: its
        // navigation counts the screens and mockups, so a new mockup would
        // otherwise rewrite every baseline here without a pixel of the design
        // system having moved.
        await expect(page.locator('main.cat-main')).toHaveScreenshot(
          `catalog-${layer.id}-${flavor}.png`,
          // Not the suite's 0.1%: a layer page runs to millions of pixels, and
          // 0.1% of it swallows a radius token changed on every card. The
          // container renders the catalog identically from run to run, so no
          // pixel may move.
          { maxDiffPixels: 0 },
        )
      })
    }
  })
}
