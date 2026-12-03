import { Badge } from '../atoms/Badge'
import { Button } from '../atoms/Button'
import { cx } from '../cx'

export interface ScoreStripProps {
  /** Names the region, e.g. `Scores`. */
  ariaLabel: string
  /** Said before the current player's name, e.g. `Au tour de`. */
  turnLabel: string
  /** Whose turn it is: the one thing every player at the table asks. */
  current: string
  /** Where the game stands, e.g. `Tour 3`, `⚠️ Dernier tour !`. */
  round: string
  roundTone?: 'neutral' | 'warning'
  /** One running total per player, in seat order. */
  players: readonly { key: string; name: string; total: string }[]
  /** The player whose turn it is, tinted. */
  currentIndex: number
  /** The players ahead (all of them on a tie), bordered in the accent; none before the first point. */
  leaderIndexes?: readonly number[]
  /** Opens the full round-by-round table, typically in a `<Sheet>`. */
  onOpenTable: () => void
  /** Accessible name of the table button. */
  tableLabel: string
}

/**
 * The head of a scoring module's turn: whose turn it is, where the game stands
 * and every running total, in two short lines — so the turn itself starts at
 * the top of a phone screen, with the full table one tap away.
 */
export function ScoreStrip({
  ariaLabel,
  turnLabel,
  current,
  round,
  roundTone = 'neutral',
  players,
  currentIndex,
  leaderIndexes = [],
  onOpenTable,
  tableLabel,
}: ScoreStripProps) {
  return (
    <section className="sc-strip" aria-label={ariaLabel}>
      <div className="sc-strip__turn">
        <span className="sc-strip__label">{turnLabel}</span>
        <span className="sc-strip__current">{current}</span>
        <Badge tone={roundTone}>{round}</Badge>
      </div>
      <div className="sc-strip__row">
        <ul className="sc-strip__totals">
          {players.map((player, index) => (
            <li
              key={player.key}
              className={cx(
                'sc-strip__player',
                index === currentIndex && 'sc-strip__player--current',
                leaderIndexes.includes(index) && 'sc-strip__player--leader',
              )}
              aria-current={index === currentIndex ? 'true' : undefined}
            >
              <span className="sc-strip__name">{player.name}</span>
              <span className="sc-strip__total">{player.total}</span>
            </li>
          ))}
        </ul>
        <Button variant="ghost" size="sm" icon="stats" label={tableLabel} onClick={onOpenTable} />
      </div>
    </section>
  )
}
