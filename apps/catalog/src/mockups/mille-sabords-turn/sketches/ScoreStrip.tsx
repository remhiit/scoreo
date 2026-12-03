import { Badge, Button } from '@scoreboards/design-system'
import './ScoreStrip.css'

export interface ScoreStripProps {
  /** Names the region, e.g. `Scores`. */
  ariaLabel: string
  /** Said before the current player's name, e.g. `Au tour de`. */
  turnLabel: string
  /** Whose turn it is, said first: the one thing every player at the table asks. */
  current: string
  /** The round in progress, e.g. `Tour 3`, or a warning such as `Dernier tour !`. */
  round: string
  roundTone?: 'neutral' | 'warning'
  players: readonly { key: string; name: string; total: string }[]
  currentIndex: number
  /** The player ahead, bordered in the accent; none before the first point. */
  leaderIndex?: number
  /** Opens the full round-by-round table (a `Sheet`). */
  onOpenTable: () => void
  tableLabel: string
}

/**
 * Sketch of a design-system molecule: the head of a scoring module's turn on a
 * phone. Whose turn it is and every running total in two short lines, where the
 * full table used to push the turn below the fold. The table itself is one tap
 * away, in a sheet.
 */
export function ScoreStrip({
  ariaLabel,
  turnLabel,
  current,
  round,
  roundTone = 'neutral',
  players,
  currentIndex,
  leaderIndex,
  onOpenTable,
  tableLabel,
}: ScoreStripProps) {
  return (
    <section className="mk-strip" aria-label={ariaLabel}>
      <div className="mk-strip__turn">
        <span className="mk-strip__label">{turnLabel}</span>
        <span className="mk-strip__current">{current}</span>
        <Badge tone={roundTone}>{round}</Badge>
      </div>
      <div className="mk-strip__row">
        <ul className="mk-strip__totals">
          {players.map((player, index) => (
            <li
              key={player.key}
              className={[
                'mk-strip__player',
                index === currentIndex && 'mk-strip__player--current',
                index === leaderIndex && 'mk-strip__player--leader',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-current={index === currentIndex ? 'true' : undefined}
            >
              <span className="mk-strip__name">{player.name}</span>
              <span className="mk-strip__total">{player.total}</span>
            </li>
          ))}
        </ul>
        <Button variant="ghost" size="sm" icon="stats" label={tableLabel} onClick={onOpenTable} />
      </div>
    </section>
  )
}
