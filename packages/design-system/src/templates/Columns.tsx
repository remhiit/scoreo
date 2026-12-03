import type { ReactNode } from 'react'
import { cx } from '../cx'

/**
 * The capped, padded column an `<ImmersiveTemplate>`'s content is laid in — what
 * a scoring module wraps its screen in. Wider than `<ScreenTemplate>`'s 600px so
 * that two `<Columns>` fit side by side; children are stacked with the screen gap.
 */
export function WideLayout({ children }: { children: ReactNode }) {
  return <div className="sc-wide">{children}</div>
}

/**
 * Two `<Column>`s side by side once the screen is wide enough to hold them
 * (900px), stacked otherwise — e.g. a module's scoreboard next to the turn
 * being counted.
 */
export function Columns({ children }: { children: ReactNode }) {
  return <div className="sc-columns">{children}</div>
}

/**
 * One column of `<Columns>`: a region landmark named after what it holds.
 * `wideOnly` keeps it off narrow screens, for a column whose content is also a
 * tap away there (e.g. a full table opened in a `<Sheet>`) and would otherwise
 * push the other one below the fold.
 */
export function Column({
  label,
  wideOnly = false,
  children,
}: {
  label: string
  wideOnly?: boolean
  children: ReactNode
}) {
  return (
    <section className={cx('sc-column', wideOnly && 'sc-column--wide-only')} aria-label={label}>
      {children}
    </section>
  )
}
