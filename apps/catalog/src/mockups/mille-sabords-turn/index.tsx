import type { Mockup } from '../../shell/types'
import { ProposedCounted, ProposedQuickEntry, ProposedStart, ProposedTable, Today } from './screens'

const mockup: Mockup = {
  id: 'mille-sabords-turn',
  title: 'Tour de 1000 Sabords jouable sans défiler',
  issue: 698,
  summary:
    'Aujourd’hui, sur téléphone, le tableau des tours et trois boutons pleine largeur (dont un Abandonner rouge) passent avant le tour : il faut défiler jusqu’aux dés, puis encore jusqu’à « Valider le score ». Proposé : une bande en tête dit à qui c’est le tour et donne les totaux (le tableau complet s’ouvre d’un tap, dans une feuille) ; le calculateur suit aussitôt ; « Valider » reste épinglé en bas avec la valeur de la main et « Annuler le coup » ; terminer et abandonner, une décision par partie, deviennent une rangée discrète en fin d’écran. Sur grand écran, les deux colonnes restent, le tableau à gauche.',
  designSystemChanges: [
    'ScoreStrip (nouvelle molécule) : joueur dont c’est le tour, badge du tour, totaux de chaque joueur (courant teinté, meneur bordé d’accent) et bouton icône qui ouvre le tableau complet (esquisse : sketches/ScoreStrip)',
    'ModuleGameActions, phase playing : prop optionnelle primary (le bouton de validation du module) ; fournie, primary et undo (en bouton icône) passent sur une seule ligne dans une ActionBar épinglée, et terminer/abandonner dans une rangée discrète (ghost, sm) en fin de contenu ; absente, rien ne change pour Skyjo, Flip 7 et Torī Valley (esquisse : sketches/TurnActions)',
    'Module 1000 Sabords : ScoreTable déplacé dans une Sheet sur téléphone (inchangé à côté du tour sur grand écran) ; le libellé du bouton porte la valeur de la main (« Valider · 1 600 pts ») ; bouton désactivé tant qu’aucun dé n’est compté dans le calculateur',
  ],
  screens: [
    { name: 'Aujourd’hui — main comptée, tour 3', frame: 'phone', render: () => <Today /> },
    { name: 'Proposé — début du tour', frame: 'phone', render: () => <ProposedStart /> },
    { name: 'Proposé — main comptée', frame: 'phone', render: () => <ProposedCounted /> },
    { name: 'Proposé — tableau des tours ouvert', frame: 'phone', render: () => <ProposedTable /> },
    { name: 'Proposé — saisie rapide', frame: 'phone', render: () => <ProposedQuickEntry /> },
  ],
}

export default mockup
