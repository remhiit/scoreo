import { ActionBar, Button, ButtonRow } from '@scoreboards/design-system'

export interface TurnActionsProps {
  /** What the turn is for, e.g. `Valider · 1 400 pts`: full width, always in reach. */
  primary: { label: string; onClick: () => void; disabled?: boolean }
  undo: { label: string; onClick: () => void; disabled?: boolean }
}

/**
 * Sketch of `ModuleGameActions`' `playing` phase with a new optional `primary`:
 * the module's own validate button, pinned in an `ActionBar` on one row with
 * undo as an icon button before it, so a turn is counted and recorded without
 * scrolling and the bar costs the dice as little height as possible. Without
 * `primary`, the component stays as it is today (Skyjo, Flip 7, Torī Valley).
 */
export function TurnActions({ primary, undo }: TurnActionsProps) {
  return (
    <ActionBar>
      <ButtonRow>
        <Button
          variant="secondary"
          icon="undo"
          label={undo.label}
          disabled={undo.disabled}
          onClick={undo.onClick}
        />
        <Button width="fill" icon="check" disabled={primary.disabled} onClick={primary.onClick}>
          {primary.label}
        </Button>
      </ButtonRow>
    </ActionBar>
  )
}

export interface GameExitProps {
  end: { label: string; onClick: () => void; disabled?: boolean }
  abandon: { label: string; onClick: () => void }
}

/**
 * Sketch of the other half of that change: ending or abandoning the game, a
 * once-per-game decision, moves to a quiet row at the end of the turn instead
 * of three full-width buttons above it. Abandon still asks for confirmation.
 */
export function GameExit({ end, abandon }: GameExitProps) {
  return (
    <ButtonRow>
      <Button variant="ghost" size="sm" icon="flag" disabled={end.disabled} onClick={end.onClick}>
        {end.label}
      </Button>
      <Button variant="ghost" size="sm" icon="delete" onClick={abandon.onClick}>
        {abandon.label}
      </Button>
    </ButtonRow>
  )
}
