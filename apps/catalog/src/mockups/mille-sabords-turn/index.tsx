import type { Mockup } from '../../shell/types'
import { ProposedCounted, ProposedQuickEntry, ProposedStart, ProposedTable, Today } from './screens'

const mockup: Mockup = {
  id: 'mille-sabords-turn',
  title: 'Tour de 1000 Sabords jouable sans défiler',
  issue: 698,
  summary:
    'Aujourd’hui, sur téléphone, le tableau des tours et trois boutons pleine largeur (dont un Abandonner rouge) passent avant le tour : il faut défiler jusqu’aux dés, puis encore jusqu’à « Valider le score ». Proposé : une bande en tête dit à qui c’est le tour et donne les totaux (le tableau complet s’ouvre d’un tap, dans une feuille) ; le calculateur suit aussitôt ; « Valider » reste épinglé en bas avec la valeur de la main et « Annuler le coup » ; terminer et abandonner, une décision par partie, deviennent une rangée discrète en fin d’écran. Sur grand écran (≥ 900 px), même écran que sur téléphone (choix de Rémi) : les deux colonnes de Columns restent, le tableau complet à gauche, et la colonne de droite reprend la bande, les onglets, le calculateur et terminer/abandonner ; le bouton épinglé et le bouton de tableau de la bande restent aussi. Ce grand écran n’est pas dessiné : les media queries répondent à la fenêtre et non au cadre, si bien que des Columns afficheraient deux colonnes dans les cadres de téléphone vus sur ordinateur. Le badge dit le tour en cours (« Tour 3 » quand le 3e commence), là où le module compte aujourd’hui les tours finis (choix de Rémi).',
  designSystemChanges: [
    'ScoreStrip (nouvelle molécule) : joueur dont c’est le tour, badge du tour, totaux de chaque joueur (courant teinté, meneur bordé d’accent) et bouton icône qui ouvre le tableau complet ; libellés en props (turnLabel « Au tour de », ariaLabel, tableLabel) pour rester traduisible (esquisse : sketches/ScoreStrip)',
    'ModuleGameActions, phase playing : prop optionnelle primary (le bouton de validation du module) ; fournie, primary et undo (en bouton icône) passent sur une seule ligne dans une ActionBar épinglée, et terminer/abandonner dans une rangée discrète (ghost, sm) en fin de contenu ; absente, rien ne change pour Skyjo, Flip 7 et Torī Valley (esquisse : sketches/TurnActions)',
    'Module 1000 Sabords : ScoreTable dans une Sheet sur téléphone ; sur grand écran il reste aussi visible à côté du tour, la bande et le bouton épinglé étant gardés ; badge du tour = tour en cours, plus tours finis ; le libellé du bouton porte la valeur de la main (« Valider · 1 400 pts ») ; bouton désactivé tant qu’aucun dé n’est compté dans le calculateur',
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
