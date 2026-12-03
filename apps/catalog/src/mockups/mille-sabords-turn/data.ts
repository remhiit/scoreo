import { calculerScore } from '../../../../../packages/module-mille-sabords/src/domain/calculateurScore'
import { lancerDes } from '../../../../../packages/module-mille-sabords/src/domain/lancerDes'
import type { EvenementCoup } from '../../../../../packages/module-mille-sabords/src/domain/modeles'
import { PLAYERS } from '../../screens/fixtures'

/** The table: three friends, two rounds played, Alice about to play the third. */
export const [ALICE, BRUNO, CHLOE] = PLAYERS.slice(0, 3)
export const TABLE_PLAYERS = [ALICE, BRUNO, CHLOE]

const manuel = (joueur: string, score: number): EvenementCoup => ({
  type: 'manuel',
  joueur,
  scoreEntre: score,
  multiplicateur: 1,
  score,
})

/** Two rounds: a good start for Chloé, a lost battle for Bruno. */
export const HISTORIQUE: EvenementCoup[] = [
  manuel(ALICE.id, 1100),
  manuel(BRUNO.id, 0),
  manuel(CHLOE.id, 2000),
  manuel(ALICE.id, 400),
  manuel(BRUNO.id, -500),
  manuel(CHLOE.id, 600),
]

/** Alice's hand, counted out: three diamonds, two gold, three sabres, the Diamond card. */
export const CARTE = 'diamond'
export const DES = lancerDes({ diamants: 3, or: 2, sabres: 3 })
export const RESULTAT = calculerScore(DES, CARTE)

/** The module's draft for that table, as `host.saveDraft` stores it. */
export const BROUILLON = {
  version: 1,
  joueurs: TABLE_PLAYERS.map((p) => p.id),
  historique: HISTORIQUE,
  tab: 'calc',
  des: DES,
  carte: CARTE,
  scoreManuel: '',
  multiplicateur: 1,
  finDemandee: false,
}

/** Running totals as the module computes them: a total never drops below zero. */
export const TOTALS = [1500, 0, 2600]
export const ROUNDS = [
  {
    label: 'Tour 1',
    cells: [{ text: '1100' }, { text: '0', tone: 'zero' as const }, { text: '2000' }],
  },
  {
    label: 'Tour 2',
    cells: [{ text: '400' }, { text: '-500', tone: 'negative' as const }, { text: '600' }],
  },
]
