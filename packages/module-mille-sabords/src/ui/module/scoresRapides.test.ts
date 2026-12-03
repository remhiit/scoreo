import { describe, expect, it } from 'vitest'
import { formatPoints } from '../../design'
import { GROUPES_RAPIDES } from './scoresRapides'

describe('GROUPES_RAPIDES', () => {
  it('names in each tooltip the points the button adds, written as the screen writes them', () => {
    for (const bouton of GROUPES_RAPIDES.flatMap((groupe) => groupe.boutons)) {
      const signe = bouton.points > 0 ? '+' : ''
      expect(bouton.titre, bouton.label).toMatch(
        new RegExp(`^${signe.replace('+', '\\+')}${formatPoints(bouton.points)} pts`),
      )
    }
  })
})
