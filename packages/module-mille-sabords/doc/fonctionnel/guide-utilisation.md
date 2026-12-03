# Guide d'utilisation — 1000 Sabords

1000 Sabords se joue **dans Scoreo**. Ce guide décrit l'écran du module ; tout ce qui l'entoure —
les joueurs, l'historique, les statistiques, l'export, le thème — appartient à Scoreo et est
décrit dans le guide de l'utilisateur, [`doc/utilisateur/`](../../../../doc/utilisateur/README.md) à la
racine du dépôt.

## Ouvrir une partie

Depuis l'accueil de Scoreo : sélectionner les joueurs (2 à 8), **Nouvelle partie**, puis
**1000 Sabords**. Le module s'ouvre directement sur l'écran de jeu — il n'a pas d'écran de
configuration à lui, puisque les joueurs viennent de l'hôte.

Rouvrir une partie enregistrée depuis l'historique de Scoreo revient sur le module, sa grille
restaurée.

## L'écran de jeu

Pensé pour se jouer sur un téléphone **sans défiler** : le tour vient d'abord, le tableau complet est
à un tap.

### La bande des scores

En tête de l'écran, deux lignes :

- **Au tour de** suivi du joueur qui joue, et un badge qui dit où en est la partie : **Tour N**, le
  numéro du tour en cours (**Tour 3** dès que le troisième commence), puis **⚠️ Dernier tour !** une
  fois les 6000 points franchis ;
- le total de chaque joueur : celui dont c'est le tour est teinté, le meneur bordé de la couleur
  d'accent.

Le bouton au bout de la ligne des totaux ouvre le **tableau des tours** dans une feuille, par-dessus
le tour, qui se ferme en touchant le fond ou avec Échap.

### Le tableau des tours

Une ligne par tour, une colonne par joueur, le score du coup dans chaque cellule et le total en bas.
Les cellules se teintent selon ce qui s'est passé : un tour à zéro, une pénalité négative, une Île de
la Tête de Mort. Le meneur est mis en avant, et le franchissement des 6000 points aussi.

Sur un téléphone, il s'ouvre depuis la bande. Sur grand écran (900 px et plus), il reste aussi
affiché en permanence dans la colonne de gauche, le tour occupant celle de droite.

### Valider, annuler, terminer

Le bouton **Valider** reste épinglé en bas de l'écran et porte ce qu'il va enregistrer : la valeur de
la main dans le calculateur (**Valider · 1 400 pts**), le score saisi en saisie rapide. Il reste grisé
tant qu'aucun dé n'est compté. À côté, le bouton **↶ Annuler le coup** retire le dernier coup joué ;
la partie est rejouée depuis son journal pour recalculer les totaux.

Deux décisions qui ne se prennent qu'une fois par partie ferment l'écran, en rangée discrète sous le
tour (organisme `ModuleGameActions` du design system, partagé par tous les modules de comptage) :

| Bouton             | Ce qu'il fait                                                                   |
| ------------------ | ------------------------------------------------------------------------------- |
| Terminer la partie | Arrête la partie avant les 6000 points, quand la table décide d'en rester là    |
| Abandonner         | Jette la partie en cours, après confirmation. Rien n'est enregistré dans Scoreo |

Rendre la main à Scoreo **sans rien perdre** — la partie reprend où elle en était — se fait avec le
✕ de la barre du module, en tête d'écran : c'est l'hôte qui le dessine, identique pour tous les
modules, et il ne jette jamais le brouillon (voir l'ADR-0034,
[`doc/adr/0034-immersive-module-grid.md`](../../../../doc/adr/0034-immersive-module-grid.md)).

### Le tour en cours

Deux onglets sous la bande, deux façons de compter le même tour.

#### 🎲 Calculateur

1. Choisir la **carte piochée** dans la liste (capitaine, sorcière, combat naval, animaux…).
2. Ajuster les six compteurs de dés avec les boutons **−** et **+** : crâne, diamant, or, singe,
   perroquet, sabre.
3. Le score se calcule en direct, avec son détail, et un rappel indique combien de dés sont posés
   sur les 8 attendus.
4. **Valider · N pts**, en bas de l'écran, enregistre le tour et passe au joueur suivant.

#### ✏️ Saisie rapide

Pour les tables qui comptent plus vite que l'application.

1. Taper le score, ou l'assembler avec les **boutons de scores fréquents**.
2. **🎩 ×2** applique le multiplicateur du capitaine ; il se retire d'un clic.
3. **🗑** remet le score à zéro.
4. **Valider · N pts**, en bas de l'écran, enregistre le tour (multiplicateur compris).

Le groupe **☠️ Île de la Tête de Mort** enregistre en un bouton un tour qui inflige la pénalité aux
adversaires : choisir le nombre de crânes, la pénalité est appliquée à chacun d'eux.

## L'écran de fin

Le badge **🏁 Partie terminée** en tête, il remplace l'écran de jeu dès que la partie est finie — 6000 points franchis et dernier tour joué,
Magie Pirate, ou fin demandée par la table.

Il affiche le vainqueur, son score et le classement complet. **Enregistrer la partie**, pleine
largeur dans la barre du bas, la range dans l'historique de Scoreo et rend la main ; **Annuler le
dernier coup**, juste dessous, revient en arrière si la partie s'est terminée par erreur.

## La reprise après fermeture

Le module sauvegarde en continu, à travers Scoreo, **la partie et le tour en cours** : les dés
saisis, l'onglet actif, le multiplicateur et la carte piochée. Fermer l'onglet en plein comptage ne
perd rien — c'est précisément ce que l'application autonome perdait avant la fusion.
