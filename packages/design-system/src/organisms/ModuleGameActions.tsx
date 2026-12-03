import type { ReactNode } from 'react'
import { Button } from '../atoms/Button'
import { ButtonRow } from '../molecules/FormRow'
import { ActionBar } from './ActionBar'

export interface ModuleGameActionsLabels {
  undo: string
  abandon: string
  save: string
  /** Only for a game the players end themselves (`onEnd`). */
  end?: string
}

interface ModuleGameActionsBase {
  labels: ModuleGameActionsLabels
  onUndo: () => void
  /** Nothing to undo yet. */
  undoDisabled?: boolean
}

/** The module's own way of recording a turn, e.g. `Valider · 1 400 pts`. */
export interface ModuleGameActionsPrimary {
  label: string
  onClick: () => void
  disabled?: boolean
}

/** During the game: undo and abandon in a row under it. */
interface PlayingActionsProps extends ModuleGameActionsBase {
  phase: 'playing'
  /**
   * Given, the turn is recorded from a bar pinned at the bottom: this button
   * filling the row, undo as an icon beside it. End and abandon, a decision
   * per game, then shrink to a quiet row where the component is rendered.
   */
  primary?: ModuleGameActionsPrimary
  onAbandon: () => void
  /** A game the players end by hand (1000 Sabords): a flag action between undo and abandon. */
  onEnd?: () => void
  endDisabled?: boolean
  onSave?: undefined
  children?: undefined
}

/** Once over: saving is what the screen is for, full width in the bottom bar, undo under it. */
interface FinishedActionsProps extends ModuleGameActionsBase {
  phase: 'finished'
  onSave: () => void
  /** Further secondary actions, after undo (e.g. resume). */
  children?: ReactNode
  onAbandon?: undefined
  onEnd?: undefined
  endDisabled?: undefined
}

export type ModuleGameActionsProps = PlayingActionsProps | FinishedActionsProps

/**
 * The actions every scoring module offers around a game: undo the last round,
 * abandon it, save it once over. One component so they read the same in every
 * game, with icons from the closed set.
 */
export function ModuleGameActions(props: ModuleGameActionsProps) {
  const { labels, onUndo, undoDisabled = false } = props
  const undo = (
    <Button variant="secondary" icon="undo" disabled={undoDisabled} onClick={onUndo}>
      {labels.undo}
    </Button>
  )
  if (props.phase === 'finished') {
    return (
      <ActionBar>
        <Button width="full" icon="save" onClick={props.onSave}>
          {labels.save}
        </Button>
        <ButtonRow>
          {undo}
          {props.children}
        </ButtonRow>
      </ActionBar>
    )
  }
  if (props.primary) {
    const { primary } = props
    return (
      <>
        <ButtonRow>
          {props.onEnd && labels.end !== undefined && (
            <Button
              variant="ghost"
              size="sm"
              icon="flag"
              disabled={props.endDisabled ?? false}
              onClick={props.onEnd}
            >
              {labels.end}
            </Button>
          )}
          <Button variant="ghost" size="sm" icon="delete" onClick={props.onAbandon}>
            {labels.abandon}
          </Button>
        </ButtonRow>
        <ActionBar>
          <ButtonRow>
            <Button
              variant="secondary"
              icon="undo"
              label={labels.undo}
              disabled={undoDisabled}
              onClick={onUndo}
            />
            <Button
              width="fill"
              icon="check"
              disabled={primary.disabled ?? false}
              onClick={primary.onClick}
            >
              {primary.label}
            </Button>
          </ButtonRow>
        </ActionBar>
      </>
    )
  }
  return (
    <ButtonRow>
      {undo}
      {props.onEnd && labels.end !== undefined && (
        <Button
          variant="secondary"
          icon="flag"
          disabled={props.endDisabled ?? false}
          onClick={props.onEnd}
        >
          {labels.end}
        </Button>
      )}
      <Button variant="danger" icon="delete" onClick={props.onAbandon}>
        {labels.abandon}
      </Button>
    </ButtonRow>
  )
}
