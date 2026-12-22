#!/usr/bin/env node
// Active l'auto-merge natif d'une PR pour `.github/workflows/auto-merge-sync.yml`,
// et prend le relais quand GitHub le refuse parce que la PR est « unstable »
// (#716, constaté sur #652 et #711) : checks requis verts, mais un check non
// requis encore en cours. Le job qui demande la fusion est lui-même un de ces
// checks, la PR reste donc UNSTABLE tant qu'il tourne : il attend la fin des
// *autres* checks, puis fusionne lui-même le SHA vérifié.
//
// Entrées : GH_TOKEN, REPO (owner/nom), NUMBER.
// Sortie `outcome` : `enabled` (auto-merge natif actif), `merged`, ou
// `stopped` (PR fermée ou autorisation retirée). Tout le reste est un échec.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const SELF_WORKFLOW = '.github/workflows/auto-merge-sync.yml'

const REVIEW_CONTEXT = 'claude/review'
const MAX_WAIT_MINUTES = 20
const MAX_WAIT_MS = MAX_WAIT_MINUTES * 60 * 1000
const POLL_INTERVAL_MS = 20 * 1000
const GH_TIMEOUT_MS = 60 * 1000
const PASSED_CONCLUSIONS = new Set(['success', 'skipped', 'neutral'])

export function isUnstableRefusal(error) {
  return /unstable status/i.test(error.message)
}

// Erreur réseau ou serveur, par opposition à un refus motivé de GitHub.
function isTransient(error) {
  return /HTTP 5\d\d|error connecting|timeout|ETIMEDOUT|connection reset|\bEOF\b/i.test(
    error.message,
  )
}

// Les check-runs de SELF_WORKFLOW sont ignorés par leur workflow, retrouvé via
// la check suite : le nom de job `sync` est partagé par plusieurs workflows.
export function summarizeChecks({ runs, checkRuns, statuses }) {
  const workflowBySuite = new Map(runs.map((run) => [run.suiteId, run.path.replace(/@.*$/, '')]))
  const pending = []
  const failed = []

  for (const { name, status, conclusion, suiteId, app } of checkRuns) {
    const workflow = workflowBySuite.get(suiteId)
    if (workflow === SELF_WORKFLOW) continue
    const label = workflow ? `${name} (${workflow.split('/').pop()})` : name
    // Un run apparu entre les deux lectures : on saura au tour suivant à quel
    // workflow il appartient.
    const unidentified = app === 'github-actions' && !workflow
    if (unidentified || status !== 'completed') pending.push(label)
    else if (!PASSED_CONCLUSIONS.has(conclusion)) failed.push(label)
  }

  // Un run en file, ou entre deux jobs, peut n'avoir encore aucun check-run en
  // cours : son propre statut le couvre.
  for (const run of runs) {
    const workflow = workflowBySuite.get(run.suiteId)
    if (workflow !== SELF_WORKFLOW && run.status !== 'completed') pending.push(workflow)
  }

  for (const { context, state } of statuses) {
    if (state === 'pending') pending.push(context)
    else if (state !== 'success') failed.push(context)
  }
  if (!statuses.some(({ context }) => context === REVIEW_CONTEXT)) pending.push(REVIEW_CONTEXT)

  return { pending, failed }
}

// Fonction pure : que faire de la PR dans l'état observé ? `checks` porte le
// SHA pour lequel il a été lu ; seul ce SHA peut être fusionné.
export function decide({ pr, checks, expired = false }) {
  const wait = (reason) =>
    expired
      ? { action: 'fail', reason: `délai de ${MAX_WAIT_MINUTES} minutes expiré : ${reason}` }
      : { action: 'wait', reason }

  if (pr.state === 'MERGED') return { action: 'merged' }
  if (pr.state !== 'OPEN') return { action: 'stop', reason: 'la PR est fermée' }
  if (!pr.labels.includes('automation:enabled')) {
    return { action: 'stop', reason: 'la PR ne porte plus automation:enabled' }
  }
  if (pr.labels.includes('automation:needs-human')) {
    return { action: 'stop', reason: 'la PR porte automation:needs-human' }
  }

  switch (pr.mergeState) {
    case 'BEHIND':
      return { action: 'fail', reason: 'PR en retard sur main (BEHIND) : mettre la branche à jour' }
    case 'DIRTY':
      return { action: 'fail', reason: 'PR en conflit avec main (DIRTY) : résoudre le conflit' }
    case 'UNKNOWN':
      return wait("GitHub n'a pas encore calculé l'état de fusion")
    case 'UNSTABLE':
    case 'CLEAN':
    case 'HAS_HOOKS':
      break
    default:
      return { action: 'enable' }
  }

  if (pr.headSha !== checks.sha) return wait('la tête de la PR a bougé, checks à relire')
  const { pending, failed } = summarizeChecks(checks)
  if (failed.length > 0) return { action: 'fail', reason: `check en échec : ${failed.join(', ')}` }
  if (pending.length > 0) return wait(`checks en attente : ${pending.join(', ')}`)
  return { action: 'merge', sha: checks.sha }
}

export async function enableAutoMerge({ github, now, sleep, log }) {
  try {
    await github.requestAutoMerge()
    return 'enabled'
  } catch (error) {
    if (!isUnstableRefusal(error)) throw error
    log(`Auto-merge refusé (PR « unstable ») : attente des autres checks. ${error.message}`)
  }

  const deadline = now() + MAX_WAIT_MS
  for (;;) {
    // Le tour qui atteindrait l'échéance est le dernier : l'attente reste bornée.
    const expired = now() + POLL_INTERVAL_MS > deadline
    let pr
    let decision
    try {
      pr = await github.readPullRequest()
      const checks = await github.readChecks(pr.headSha)
      decision = decide({ pr, checks, expired })
      if (decision.action === 'merge') {
        // Lire les checks prend du temps : label, état et tête sont revérifiés
        // juste avant de fusionner.
        pr = await github.readPullRequest()
        decision = decide({ pr, checks, expired })
      }
    } catch (error) {
      if (expired) {
        throw new Error(`délai de ${MAX_WAIT_MINUTES} minutes expiré : ${error.message}`, {
          cause: error,
        })
      }
      decision = { action: 'wait', reason: `lecture impossible, nouvel essai : ${error.message}` }
    }

    switch (decision.action) {
      case 'merged':
        log('PR déjà fusionnée.')
        return 'merged'
      case 'stop':
        log(`Arrêt sans fusion : ${decision.reason}.`)
        return 'stopped'
      case 'fail':
        throw new Error(decision.reason)
      case 'merge':
        try {
          await github.merge(decision.sha)
        } catch (error) {
          const current = await github.readPullRequest().catch(() => null)
          if (current?.state !== 'MERGED') {
            if (!isTransient(error) || expired) throw error
            // Le tour suivant revérifie tout avant de réessayer.
            log(`Fusion interrompue, nouvel essai : ${error.message}`)
            break
          }
        }
        log(`PR fusionnée sur ${decision.sha}.`)
        return 'merged'
      case 'enable':
        try {
          await github.activateAutoMerge(pr)
          log(`PR ${pr.mergeState} : auto-merge natif activé.`)
          return 'enabled'
        } catch (error) {
          if (expired || !(isUnstableRefusal(error) || isTransient(error))) throw error
          log(`Activation refusée, nouvel essai : ${error.message}`)
        }
        break
      default:
        log(`En attente : ${decision.reason}.`)
    }
    await sleep(POLL_INTERVAL_MS)
  }
}

function runGh(args) {
  try {
    return execFileSync('gh', args, {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      timeout: GH_TIMEOUT_MS,
    })
  } catch (error) {
    throw new Error(error.stderr?.trim() || error.message, { cause: error })
  }
}

const ENABLE_MUTATION = `mutation($id: ID!, $sha: GitObjectID!) {
  enablePullRequestAutoMerge(input: { pullRequestId: $id, mergeMethod: SQUASH, expectedHeadOid: $sha }) {
    clientMutationId
  }
}`

export function createGitHub({ gh = runGh, repo, number }) {
  // `--jq` imprime un objet JSON par ligne, sur toutes les pages.
  const list = (path, jq) =>
    gh(['api', '--paginate', `repos/${repo}/${path}`, '--jq', jq])
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line))

  return {
    async requestAutoMerge() {
      gh(['pr', 'merge', number, '--repo', repo, '--auto', '--squash'])
    },
    // La mutation plutôt que `gh pr merge --auto` : sur une PR UNSTABLE, gh
    // ignore `--auto` et fusionne aussitôt, sans regarder les checks non
    // requis. La mutation, elle, ne fait qu'activer ou refuser.
    async activateAutoMerge({ id, headSha }) {
      gh([
        'api',
        'graphql',
        '-f',
        `query=${ENABLE_MUTATION}`,
        '-f',
        `id=${id}`,
        '-f',
        `sha=${headSha}`,
      ])
    },
    async readPullRequest() {
      const fields = 'id,state,labels,headRefOid,mergeStateStatus'
      const pr = JSON.parse(gh(['pr', 'view', number, '--repo', repo, '--json', fields]))
      return {
        id: pr.id,
        state: pr.state,
        labels: pr.labels.map((label) => label.name),
        headSha: pr.headRefOid,
        mergeState: pr.mergeStateStatus,
      }
    },
    // Les runs d'abord : un run terminé a déjà tous ses check-runs, qu'on lit
    // ensuite ; l'ordre inverse pourrait en manquer.
    async readChecks(sha) {
      const runs = list(
        `actions/runs?head_sha=${sha}&per_page=100`,
        '.workflow_runs[] | {suiteId: .check_suite_id, path, status}',
      )
      const checkRuns = list(
        `commits/${sha}/check-runs?per_page=100`,
        '.check_runs[] | {name, status, conclusion, suiteId: .check_suite.id, app: .app.slug}',
      )
      const statuses = list(`commits/${sha}/status?per_page=100`, '.statuses[] | {context, state}')
      return { sha, runs, checkRuns, statuses }
    },
    async merge(sha) {
      gh(['pr', 'merge', number, '--repo', repo, '--squash', '--match-head-commit', sha])
    },
  }
}

async function main() {
  const { REPO, NUMBER, GITHUB_OUTPUT } = process.env
  if (!REPO || !NUMBER) throw new Error('REPO et NUMBER sont requis')
  const outcome = await enableAutoMerge({
    github: createGitHub({ repo: REPO, number: NUMBER }),
    now: Date.now,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    log: console.log,
  })
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `outcome=${outcome}\n`)
}

// Même garde que close-linked-issues.mjs : importer le module ne lance rien.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(
      `::error::PR #${process.env.NUMBER} non fusionnée : ${error.message.replaceAll('\n', '%0A')}`,
    )
    process.exit(1)
  })
}
