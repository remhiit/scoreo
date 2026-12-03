import { lancerDes } from '../../../../packages/module-mille-sabords/src/domain/lancerDes'
import type { EvenementCoup } from '../../../../packages/module-mille-sabords/src/domain/modeles'
import { PLAYERS } from './fixtures'

/**
 * 1000 Sabords mid-game, for the Écrans page.
 *
 * The table: three friends, two rounds played, Alice about to play the third.
 */
const [ALICE, BRUNO, CHLOE] = PLAYERS.slice(0, 3)
export const TABLE_PLAYERS = [ALICE, BRUNO, CHLOE]

const manuel = (joueur: string, score: number): EvenementCoup => ({
  type: 'manuel',
  joueur,
  scoreEntre: score,
  multiplicateur: 1,
  score,
})

/** Two rounds: a good start for Chloé, a lost battle for Bruno. */
const HISTORIQUE: EvenementCoup[] = [
  manuel(ALICE.id, 1100),
  manuel(BRUNO.id, 0),
  manuel(CHLOE.id, 2000),
  manuel(ALICE.id, 400),
  manuel(BRUNO.id, -500),
  manuel(CHLOE.id, 600),
]

/** Alice's hand, counted out: three diamonds, two gold, three sabres, the Diamond card. */
const CARTE = 'diamond'
const DES = lancerDes({ diamants: 3, or: 2, sabres: 3 })

/** The module's draft for that table, as `host.saveDraft` stores it. */
export const MILLE_SABORDS_DRAFT = {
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
