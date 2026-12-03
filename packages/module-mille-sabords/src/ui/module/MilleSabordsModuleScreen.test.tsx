// @vitest-environment jsdom
import type { ModuleHost, ModuleMatch } from '@scoreboards/module-api'
import { assertMatchConsistent, newGameType, type Player } from '@scoreboards/shared-domain'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MilleSabordsModuleScreen from './MilleSabordsModuleScreen'

afterEach(cleanup)

const JOUEURS: Player[] = [
  { id: 'p1', name: 'Anne Bonny', active: true },
  { id: 'p2', name: 'Mary Read', active: true },
]

const TYPE_DE_JEU = newGameType('gt-sabords', '1000 Sabords', 'HIGHEST_SCORE', {
  moduleId: 'mille-sabords',
})

/** A host that remembers its draft, which is the whole point of the trio. */
function hoteFactice(draft?: unknown) {
  const saved: ModuleMatch[] = []
  let brouillon = draft
  const host: ModuleHost = {
    getPlayers: () => JOUEURS,
    gameType: TYPE_DE_JEU,
    saveMatch: (match) => {
      saved.push(match)
      brouillon = undefined
      return 'match-1'
    },
    loadDraft: () => brouillon,
    saveDraft: (state) => {
      // Round-tripped through JSON, as localStorage would: a state that cannot
      // survive that is not really persisted.
      brouillon = JSON.parse(JSON.stringify(state))
    },
    clearDraft: () => {
      brouillon = undefined
    },
  }
  return { host, saved, brouillon: () => brouillon }
}

function saisirScore(valeur: string) {
  fireEvent.click(screen.getByRole('tab', { name: /Saisie rapide/ }))
  fireEvent.change(screen.getByLabelText('Score'), { target: { value: valeur } })
  fireEvent.click(screen.getByRole('button', { name: /^Valider/ }))
}

describe('MilleSabordsModuleScreen', () => {
  it('opens the turn with whose turn it is, the round and the totals', () => {
    const { host } = hoteFactice()
    render(
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />,
    )
    saisirScore('500')

    const bande = screen.getByRole('region', { name: 'Scores' })
    expect(bande.textContent).toContain('Au tour de')
    expect(bande.textContent).toContain('Mary Read')
    expect(bande.textContent).toContain('Tour 1')
    expect(within(bande).getAllByRole('listitem')[0].textContent).toContain('500')
  })

  it('names the round being played, as soon as it starts', () => {
    const { host } = hoteFactice()
    render(
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />,
    )
    saisirScore('100')
    saisirScore('200')

    // Both players have played round 1: round 2 is the one starting.
    expect(screen.getByRole('region', { name: 'Scores' }).textContent).toContain('Tour 2')
  })

  it('carries the worth of the hand on the pinned button, disabled until a die is counted', () => {
    const { host, brouillon } = hoteFactice()
    render(
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />,
    )
    expect(
      (screen.getByRole('button', { name: 'Valider le score' }) as HTMLButtonElement).disabled,
    ).toBe(true)

    for (let i = 0; i < 6; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Ajouter un Diamant' }))
    }
    const valider = screen.getByRole('button', { name: /^Valider · .* pts$/ })
    // Six diamonds: 600 for the faces, 1000 for the set, grouped the French way.
    expect(valider.textContent).toMatch(/^Valider · 1\s600 pts$/)
    fireEvent.click(valider)

    expect((brouillon() as { historique: unknown[] }).historique).toHaveLength(1)
  })

  it('shows the typed score, captain included, on the button in quick entry', () => {
    const { host } = hoteFactice()
    render(
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />,
    )
    fireEvent.click(screen.getByRole('tab', { name: /Saisie rapide/ }))
    fireEvent.change(screen.getByLabelText('Score'), { target: { value: '400' } })
    fireEvent.click(screen.getByRole('button', { name: '×2' }))

    expect(screen.getByRole('button', { name: /^Valider · 800 pts$/ })).toBeDefined()
  })

  it('borders every leader in the strip on a tie, as the table does', () => {
    const { host } = hoteFactice()
    render(
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />,
    )
    saisirScore('500')
    saisirScore('500')

    const joueurs = within(screen.getByRole('region', { name: 'Scores' })).getAllByRole('listitem')
    expect(joueurs.map((li) => li.className.includes('sc-strip__player--leader'))).toEqual([
      true,
      true,
    ])
  })

  it('opens the full table in a sheet from the strip, and closes it', () => {
    const { host } = hoteFactice()
    render(
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />,
    )
    saisirScore('300')

    fireEvent.click(screen.getByRole('button', { name: 'Voir le tableau des tours' }))
    const feuille = screen.getByRole('dialog', { name: 'Tableau des tours' })
    expect(within(feuille).getByRole('row', { name: /Tour 1/ }).textContent).toContain('300')

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Tableau des tours' })).toBeNull()
  })

  it('names the players the host knows, not the ids it scores by', () => {
    const { host } = hoteFactice()
    render(
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />,
    )

    expect(screen.getByRole('columnheader', { name: 'Anne Bonny' })).toBeDefined()
    expect(screen.getByRole('columnheader', { name: 'Mary Read' })).toBeDefined()
    expect(
      within(screen.getByRole('region', { name: 'Scores' })).getByText('Mary Read'),
    ).toBeDefined()
  })

  it('keeps the dice and the card across a reload', () => {
    const { host } = hoteFactice()
    const ecran = (
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />
    )
    render(ecran)

    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un Diamant' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un Diamant' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un Or' }))
    fireEvent.change(screen.getByLabelText('Carte piochée'), { target: { value: 'captain' } })

    // The reload the Kotlin app lost this to: four module-level `var`s that
    // were never written anywhere.
    cleanup()
    render(ecran)

    expect(screen.getByLabelText('Diamant : compteur').textContent).toBe('2')
    expect(screen.getByLabelText('Or : compteur').textContent).toBe('1')
    expect((screen.getByLabelText('Carte piochée') as HTMLSelectElement).value).toBe('captain')
  })

  it('keeps the standings across a reload', () => {
    const { host } = hoteFactice()
    const ecran = (
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />
    )
    render(ecran)

    saisirScore('1300')
    cleanup()
    render(ecran)

    // Thousands set apart by a space, in the grid as on the strip.
    expect(screen.getByRole('row', { name: /Tour 1/ }).textContent).toContain('1\u202f300')
    expect(screen.getByRole('row', { name: /Total/ }).textContent).toContain('1\u202f300')
    expect(screen.getByRole('region', { name: 'Scores' }).textContent).toContain('1\u202f300')
  })

  it.each([
    ['a payload from another version', { version: 99, joueurs: ['p1', 'p2'], historique: [] }],
    ['a truncated payload', '{"version":1,"joueurs":['],
    ['a payload for another table', { version: 1, joueurs: ['x', 'y'], historique: [] }],
  ])('starts a clean game on %s rather than crashing', (_label, draft) => {
    const { host } = hoteFactice(draft)

    render(
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />,
    )

    expect(screen.getByText(/Aucun coup joué/)).toBeDefined()
    expect(screen.getByRole('button', { name: /Annuler le coup/ })).toHaveProperty('disabled', true)
  })

  it('reopens the match the host handed back instead of the draft', () => {
    const { host } = hoteFactice({ version: 1, joueurs: ['p1', 'p2'], historique: [] })

    render(
      <MilleSabordsModuleScreen
        host={host}
        playerIds={['p1', 'p2']}
        editing={{
          matchId: 'match-1',
          version: 1,
          data: {
            joueurs: ['p1', 'p2'],
            historique: [
              { type: 'manuel', joueur: 'p1', scoreEntre: 700, multiplicateur: 1, score: 700 },
            ],
          },
        }}
        onExit={() => undefined}
      />,
    )

    expect(screen.getByRole('row', { name: /Tour 1/ }).textContent).toContain('700')
  })

  it('hands the host a match whose rounds add up, then leaves', () => {
    const { host, saved } = hoteFactice()
    const onExit = vi.fn()
    render(<MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={onExit} />)

    saisirScore('900')
    saisirScore('400')
    fireEvent.click(screen.getByRole('button', { name: /Terminer la partie/ }))
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer la partie/ }))

    expect(saved).toHaveLength(1)
    expect(() => assertMatchConsistent(saved[0], TYPE_DE_JEU)).not.toThrow()
    expect(saved[0].playerScores).toEqual([
      { playerId: 'p1', score: 900 },
      { playerId: 'p2', score: 400 },
    ])
    expect(saved[0].manualWinners).toEqual(['p1'])
    expect(onExit).toHaveBeenCalledOnce()
  })

  it('updates the match it reopened rather than filing a second one', () => {
    const { host, saved } = hoteFactice()
    render(
      <MilleSabordsModuleScreen
        host={host}
        playerIds={['p1', 'p2']}
        editing={{
          matchId: 'match-7',
          version: 1,
          data: { joueurs: ['p1', 'p2'], historique: [] },
        }}
        onExit={() => undefined}
      />,
    )

    saisirScore('100')
    saisirScore('200')
    fireEvent.click(screen.getByRole('button', { name: /Terminer la partie/ }))
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer la partie/ }))

    expect(saved[0].id).toBe('match-7')
  })

  it('reopens a match whose winner was not seated first, keeping its seating', () => {
    const { host, saved } = hoteFactice()
    render(
      <MilleSabordsModuleScreen
        host={host}
        // The host reopens with `Match.playerScores` ids, in ranking order:
        // Mary Read won, so she comes first, unlike in `moduleData.joueurs`.
        playerIds={['p2', 'p1']}
        editing={{
          matchId: 'match-9',
          version: 1,
          data: {
            joueurs: ['p1', 'p2'],
            historique: [
              { type: 'manuel', joueur: 'p1', scoreEntre: 300, multiplicateur: 1, score: 300 },
              { type: 'manuel', joueur: 'p2', scoreEntre: 800, multiplicateur: 1, score: 800 },
            ],
          },
        }}
        onExit={() => undefined}
      />,
    )

    const tour = screen.getByRole('row', { name: /Tour 1/ }).textContent ?? ''
    expect(tour.indexOf('300')).toBeLessThan(tour.indexOf('800'))

    fireEvent.click(screen.getByRole('button', { name: /Terminer la partie/ }))
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer la partie/ }))

    expect(saved[0].id).toBe('match-9')
    expect(saved[0].moduleData?.data).toEqual(expect.objectContaining({ joueurs: ['p1', 'p2'] }))
  })

  it('never touches the draft of a new game in progress while reopening a match', () => {
    const brouillonInitial = { version: 1, joueurs: ['p1', 'p2'], historique: [] }
    const { host, brouillon } = hoteFactice(brouillonInitial)
    const saveDraft = vi.spyOn(host, 'saveDraft')
    const clearDraft = vi.spyOn(host, 'clearDraft')
    const { unmount } = render(
      <MilleSabordsModuleScreen
        host={host}
        playerIds={['p1', 'p2']}
        editing={{
          matchId: 'match-3',
          version: 1,
          data: { joueurs: ['p1', 'p2'], historique: [] },
        }}
        onExit={() => undefined}
      />,
    )

    saisirScore('500')
    fireEvent.click(screen.getByRole('button', { name: /Abandonner$/ }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abandonner' }))
    unmount()

    expect(saveDraft).not.toHaveBeenCalled()
    expect(clearDraft).not.toHaveBeenCalled()
    expect(brouillon()).toEqual(brouillonInitial)
  })

  // Stepping out is no longer a button the module draws itself — that is the
  // host's ✕ now (#389) — so from the module's side it is simply never calling
  // `clearDraft`, unlike abandoning.
  it('drops the draft when the players abandon', () => {
    const { host, brouillon } = hoteFactice()
    render(
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />,
    )

    saisirScore('500')
    expect(brouillon()).not.toBeUndefined()

    fireEvent.click(screen.getByRole('button', { name: /Abandonner$/ }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abandonner' }))

    expect(brouillon()).toBeUndefined()
  })

  it('announces the last round once someone crosses 6000', () => {
    const { host } = hoteFactice()
    render(
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />,
    )

    saisirScore('6200')

    expect(screen.getByText(/Dernier tour/)).toBeDefined()
  })

  it('previews the score of the hand being counted, before it is recorded', () => {
    const { host } = hoteFactice()
    render(
      <MilleSabordsModuleScreen host={host} playerIds={['p1', 'p2']} onExit={() => undefined} />,
    )

    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Ajouter un Diamant' }))
    }

    // 4 diamonds: 400 points, plus the 200 series bonus.
    expect(screen.getByText('600 pts')).toBeDefined()
  })
})
