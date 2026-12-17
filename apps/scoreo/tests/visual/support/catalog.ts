/**
 * The design-system catalog (`apps/catalog/`), as the visual suite serves it:
 * its production build, `apps/catalog/dist/`, on a `vite preview` of its own
 * (`playwright.visual.config.ts`). Neither Scoreo's visual port (4183) nor the
 * e2e suite's.
 */
export const CATALOG_PORT = 4184

const CATALOG_URL = `http://127.0.0.1:${CATALOG_PORT}`

/**
 * The catalog's atomic layers, by the hash its navigation uses and the title its
 * page heading shows. Spelled out rather than imported from
 * `apps/catalog/src/shell/types.ts`: a renamed layer must fail here loudly, not
 * silently retarget a baseline.
 */
export const CATALOG_LAYERS = [
  { id: 'tokens', title: 'Tokens' },
  { id: 'atoms', title: 'Atomes' },
  { id: 'molecules', title: 'Molécules' },
  { id: 'organisms', title: 'Organismes' },
  { id: 'templates', title: 'Templates' },
] as const

export type CatalogFlavor = 'latte' | 'mocha'

/**
 * One layer's page, its theme pinned by the URL (`Catalog.tsx#initialTheme`):
 * neither the storage nor `prefers-color-scheme` can move it. The accent stays
 * the default one, mauve — photographing all fourteen is out of scope.
 */
export const catalogPage = (layer: string, flavor: CatalogFlavor) =>
  `${CATALOG_URL}/?flavor=${flavor}&accent=mauve#${layer}`
