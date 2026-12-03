import {
  ImmersiveTemplate,
  NumberField,
  Select,
  Sheet,
  Stack,
  StatusLine,
  TabPanel,
  Tabs,
  Text,
  Button,
  Chip,
  WideLayout,
} from '@scoreboards/design-system'
import type { ReactNode } from 'react'
import { moduleScoreScreen } from 'scoreo/catalog'
import {
  DieCounter,
  ModuleRoot,
  ScorePreview,
  ScoreTable,
} from '../../../../../packages/module-mille-sabords/src/design'
import {
  CARTES,
  TYPES_DES,
} from '../../../../../packages/module-mille-sabords/src/domain/constantes'
import {
  LANCER_DES_VIDE,
  totalDes,
  valeurDe,
  type LancerDes,
} from '../../../../../packages/module-mille-sabords/src/domain/lancerDes'
import {
  CRANES_ILE_RAPIDE,
  GROUPES_RAPIDES,
} from '../../../../../packages/module-mille-sabords/src/ui/module/scoresRapides'
import { bindModule, NOW, seededServices } from '../../screens/fixtures'
import { LiveApp } from '../../screens/LiveApp'
import { BROUILLON, CARTE, DES, RESULTAT, ROUNDS, TABLE_PLAYERS, TOTALS } from './data'
import { ScoreStrip } from './sketches/ScoreStrip'
import { GameExit, TurnActions } from './sketches/TurnActions'

const noop = () => {}

const TABS = [
  { value: 'calc', label: '🎲 Calculateur' },
  { value: 'manual', label: '✏️ Saisie rapide' },
]

/**
 * Today: the real module, on the same table, Alice's hand counted out. On a
 * phone the scoreboard and three full-width buttons come first; the turn
 * starts below the fold.
 */
export function Today() {
  return (
    <LiveApp
      services={() => {
        const services = seededServices()
        const gameTypeId = bindModule(services, 'mille-sabords')
        services.matchDraftRepository.save({
          gameTypeId,
          playerIds: TABLE_PLAYERS.map((p) => p.id),
          rounds: [],
          updatedAt: NOW,
          moduleState: { moduleId: 'mille-sabords', state: BROUILLON },
        })
        return services
      }}
      screen={(services) =>
        moduleScoreScreen(
          'mille-sabords',
          services.gameTypeRepository.getAll().find((g) => g.moduleId === 'mille-sabords')!.id,
          TABLE_PLAYERS.map((p) => p.id),
        )
      }
    />
  )
}

/** The proposed turn: one shell for every state below. */
function ProposedTurn({
  tab = 'calc',
  des = DES,
  tableOpen = false,
  primary,
  children,
}: {
  tab?: 'calc' | 'manual'
  des?: LancerDes
  tableOpen?: boolean
  primary: string
  children: ReactNode
}) {
  return (
    <ImmersiveTemplate title="1000 Sabords" exit={{ label: 'Quitter la partie', onClick: noop }}>
      <ModuleRoot>
        <WideLayout>
          <ScoreStrip
            ariaLabel="Scores"
            turnLabel="Au tour de"
            current="Alice"
            round="Tour 3"
            players={TABLE_PLAYERS.map((p, i) => ({
              key: p.id,
              name: p.name,
              total: String(TOTALS[i]),
            }))}
            currentIndex={0}
            leaderIndex={2}
            tableLabel="Voir le tableau des tours"
            onOpenTable={noop}
          />

          <Tabs ariaLabel="Mode de saisie" options={TABS} value={tab} onChange={noop} />
          {children}

          <GameExit
            end={{ label: 'Terminer la partie', onClick: noop }}
            abandon={{ label: 'Abandonner', onClick: noop }}
          />

          <TurnActions
            primary={{
              label: primary,
              onClick: noop,
              disabled: totalDes(des) === 0 && tab === 'calc',
            }}
            undo={{ label: 'Annuler le coup', onClick: noop }}
          />

          <Sheet open={tableOpen} title="Tableau des tours" onClose={noop}>
            <ScoreTable
              cornerLabel="Tour"
              players={TABLE_PLAYERS.map((p) => ({ key: p.id, name: p.name }))}
              currentIndex={0}
              rounds={ROUNDS}
              emptyLabel="Aucun coup joué pour l’instant."
              totalLabel="Total"
              totals={TOTALS.map((value, i) => ({ value, tone: i === 2 ? 'leading' : 'default' }))}
            />
          </Sheet>
        </WideLayout>
      </ModuleRoot>
    </ImmersiveTemplate>
  )
}

/** The calculator, card first: it is drawn before the dice are rolled. */
function Calculator({ des, preview }: { des: LancerDes; preview: boolean }) {
  const total = totalDes(des)
  return (
    <TabPanel ariaLabel="Calculateur">
      <Select
        label="Carte piochée"
        value={preview ? CARTE : 'none'}
        options={CARTES.map((carte) => ({ value: carte.id, label: carte.label }))}
        onChange={noop}
      />
      <Stack gap={1}>
        {TYPES_DES.map((type) => (
          <DieCounter
            key={type.id}
            face={type.icone}
            label={type.label}
            count={valeurDe(des, type.id)}
            onDecrease={noop}
            onIncrease={noop}
          />
        ))}
      </Stack>
      <StatusLine tone={total === 8 ? 'success' : 'warning'}>{`${total} / 8 dés`}</StatusLine>
      {preview && (
        <ScorePreview score={`${RESULTAT.score} pts`} tone="positive" details={RESULTAT.details} />
      )}
    </TabPanel>
  )
}

const POINTS = new Intl.NumberFormat('fr-FR')

/** Proposed, start of a turn: whose turn and the totals on top, then straight into the dice. */
export function ProposedStart() {
  return (
    <ProposedTurn des={LANCER_DES_VIDE} primary="Valider le score">
      <Calculator des={LANCER_DES_VIDE} preview={false} />
    </ProposedTurn>
  )
}

/** Proposed, dice counted: the worth of the hand rides on the button that records it. */
export function ProposedCounted() {
  return (
    <ProposedTurn primary={`Valider · ${POINTS.format(RESULTAT.score)} pts`}>
      <Calculator des={DES} preview />
    </ProposedTurn>
  )
}

/** Proposed, full table: one tap on the strip, in a sheet over the turn. */
export function ProposedTable() {
  return (
    <ProposedTurn tableOpen primary={`Valider · ${POINTS.format(RESULTAT.score)} pts`}>
      <Calculator des={DES} preview />
    </ProposedTurn>
  )
}

/** Proposed, quick entry: same strip and same pinned button, the field and shortcuts in between. */
export function ProposedQuickEntry() {
  return (
    <ProposedTurn tab="manual" primary="Valider · 400 pts">
      <TabPanel ariaLabel="Saisie rapide">
        <Stack gap={1}>
          <Text variant="label">Score</Text>
          <Stack direction="row" gap={2} align="center">
            <NumberField mode="plain" ariaLabel="Score" value="400" onChange={noop} />
            <Button
              variant="secondary"
              icon="delete"
              label="Remettre le score à zéro"
              onClick={noop}
            />
          </Stack>
        </Stack>
        <Stack gap={3}>
          {GROUPES_RAPIDES.map((groupe) => (
            <Stack gap={1} key={groupe.titre}>
              <Text variant="label">{groupe.titre}</Text>
              <Stack direction="row" gap={1} wrap>
                {groupe.boutons.map((bouton) => (
                  <Button
                    key={bouton.label}
                    variant="secondary"
                    size="sm"
                    title={bouton.titre}
                    onClick={noop}
                  >
                    {bouton.label}
                  </Button>
                ))}
              </Stack>
            </Stack>
          ))}
          <Stack gap={1}>
            <Text variant="label">🎩 Capitaine</Text>
            <Stack direction="row" gap={1}>
              <Chip selected={false} onClick={noop}>
                ×2
              </Chip>
            </Stack>
          </Stack>
          <Stack gap={1}>
            <Text variant="label">☠️ Île de la Tête de Mort</Text>
            <Stack direction="row" gap={1} wrap>
              {CRANES_ILE_RAPIDE.map((cranes) => (
                <Button key={cranes} variant="danger" size="sm" onClick={noop}>
                  {`${cranes}💀`}
                </Button>
              ))}
            </Stack>
          </Stack>
        </Stack>
      </TabPanel>
    </ProposedTurn>
  )
}
