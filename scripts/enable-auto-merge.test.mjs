import { describe, expect, it, vi } from 'vitest'
import {
  SELF_WORKFLOW,
  createGitHub,
  decide,
  enableAutoMerge,
  isStateRefusal,
  summarizeChecks,
} from './enable-auto-merge.mjs'

const SHA = 'a'.repeat(40)
const OTHER_SHA = 'b'.repeat(40)
const UNSTABLE_ERROR =
  'GraphQL: Pull request Pull request is in unstable status (enablePullRequestAutoMerge)'

const RUNS = [
  { suiteId: 1, path: '.github/workflows/ci.yml', status: 'completed' },
  { suiteId: 2, path: SELF_WORKFLOW, status: 'in_progress' },
  { suiteId: 3, path: SELF_WORKFLOW, status: 'completed' },
  { suiteId: 4, path: '.github/workflows/project-sync.yml', status: 'completed' },
]

function check(name, conclusion = 'success', overrides = {}) {
  return { name, status: 'completed', conclusion, suiteId: 1, app: 'github-actions', ...overrides }
}

function running(name, overrides = {}) {
  return check(name, null, { status: 'in_progress', ...overrides })
}

function pullRequest(overrides = {}) {
  return {
    id: 'PR_node',
    state: 'OPEN',
    labels: ['automation:enabled', 'automation:review-pass'],
    headSha: SHA,
    mergeState: 'UNSTABLE',
    ...overrides,
  }
}

function checksOf(overrides = {}) {
  return {
    sha: SHA,
    runs: RUNS,
    checkRuns: [check('test'), check('visual')],
    statuses: [{ context: 'claude/review', state: 'success' }],
    ...overrides,
  }
}

const decideWith = (pr = {}, checks = {}, expired = false) =>
  decide({ pr: pullRequest(pr), checks: checksOf(checks), expired })

describe('decide', () => {
  it('merges the verified SHA when every other check is green', () => {
    expect(decideWith()).toEqual({ action: 'merge', sha: SHA })
  })

  it('waits for checks still in progress, naming them', () => {
    const decision = decideWith({}, { checkRuns: [check('test'), running('visual')] })
    expect(decision.action).toBe('wait')
    expect(decision.reason).toContain('visual')
  })

  it('waits for a workflow run whose jobs have no check-run yet', () => {
    const runs = [...RUNS, { suiteId: 9, path: '.github/workflows/late.yml', status: 'queued' }]
    const decision = decideWith({}, { runs })
    expect(decision.action).toBe('wait')
    expect(decision.reason).toContain('late.yml')
  })

  it('counts skipped and neutral as passed', () => {
    const checkRuns = [check('label', 'skipped'), check('info', 'neutral')]
    expect(decideWith({}, { checkRuns }).action).toBe('merge')
  })

  it.each(['failure', 'cancelled', 'timed_out', 'action_required', 'stale', 'startup_failure'])(
    'fails on a non-required check concluded %s, naming it',
    (conclusion) => {
      const decision = decideWith({}, { checkRuns: [check('test'), check('visual', conclusion)] })
      expect(decision.action).toBe('fail')
      expect(decision.reason).toContain('visual')
    },
  )

  it('ignores the current run and an earlier failure of auto-merge-sync.yml', () => {
    const checkRuns = [
      check('test'),
      running('sync', { suiteId: 2 }),
      check('sync', 'failure', { suiteId: 3 }),
    ]
    expect(decideWith({}, { checkRuns }).action).toBe('merge')
  })

  it('does not ignore a job named sync that belongs to another workflow', () => {
    const decision = decideWith({}, { checkRuns: [check('sync', 'failure', { suiteId: 4 })] })
    expect(decision.action).toBe('fail')
    expect(decision.reason).toContain('project-sync.yml')
  })

  it('waits when the workflow of a check-run is not known yet, even if it failed', () => {
    const checkRuns = [check('sync', 'failure', { suiteId: 99 })]
    expect(decideWith({}, { checkRuns }).action).toBe('wait')
  })

  it('judges a check of another app without looking for its workflow', () => {
    const fromApp = { suiteId: 99, app: 'some-app' }
    expect(decideWith({}, { checkRuns: [check('scan', 'success', fromApp)] }).action).toBe('merge')
    expect(decideWith({}, { checkRuns: [check('scan', 'failure', fromApp)] }).action).toBe('fail')
  })

  it.each([
    ['missing', [], 'wait'],
    ['pending', [{ context: 'claude/review', state: 'pending' }], 'wait'],
    ['failure', [{ context: 'claude/review', state: 'failure' }], 'fail'],
  ])('never merges with claude/review %s', (_label, statuses, action) => {
    const decision = decideWith({}, { statuses })
    expect(decision.action).toBe(action)
    expect(decision.reason).toContain('claude/review')
  })

  it('fails on another commit status in error', () => {
    const statuses = [
      { context: 'claude/review', state: 'success' },
      { context: 'external', state: 'error' },
    ]
    expect(decideWith({}, { statuses })).toMatchObject({ action: 'fail' })
  })

  it('does not merge when the head moved since the checks were read', () => {
    expect(decideWith({ headSha: OTHER_SHA }).action).toBe('wait')
  })

  it('stops when automation:enabled was removed', () => {
    expect(decideWith({ labels: [] }).action).toBe('stop')
  })

  it('stops when automation:needs-human is present', () => {
    const labels = ['automation:enabled', 'automation:needs-human']
    expect(decideWith({ labels }).action).toBe('stop')
  })

  it('stops on a closed PR and reports a merged one', () => {
    expect(decideWith({ state: 'CLOSED' }).action).toBe('stop')
    expect(decideWith({ state: 'MERGED', labels: [] }).action).toBe('merged')
  })

  it.each(['BEHIND', 'DIRTY'])('fails without merging when the PR is %s', (mergeState) => {
    const decision = decideWith({ mergeState })
    expect(decision.action).toBe('fail')
    expect(decision.reason).toContain(mergeState)
  })

  it('retries the native auto-merge when the PR became BLOCKED', () => {
    expect(decideWith({ mergeState: 'BLOCKED' }).action).toBe('enable')
  })

  it('waits while GitHub has not computed the merge state', () => {
    expect(decideWith({ mergeState: 'UNKNOWN' }).action).toBe('wait')
  })

  it('turns a wait into a failure once expired, but still merges a green PR', () => {
    const decision = decideWith({}, { checkRuns: [running('visual')] }, true)
    expect(decision.action).toBe('fail')
    expect(decision.reason).toMatch(/20 minutes.*visual/)
    expect(decideWith({}, {}, true).action).toBe('merge')
  })
})

describe('summarizeChecks', () => {
  it('matches the workflow path without its @ref suffix', () => {
    const runs = [{ suiteId: 2, path: `${SELF_WORKFLOW}@refs/heads/main`, status: 'in_progress' }]
    const checks = checksOf({ runs, checkRuns: [running('sync', { suiteId: 2 })] })
    expect(summarizeChecks(checks)).toEqual({ pending: [], failed: [] })
  })
})

describe('isStateRefusal', () => {
  it('recognizes only the refusals due to the merge state', () => {
    expect(isStateRefusal(new Error(UNSTABLE_ERROR))).toBe(true)
    expect(isStateRefusal(new Error(UNSTABLE_ERROR.replace('unstable', 'clean')))).toBe(true)
    expect(isStateRefusal(new Error('Auto merge is not allowed for this repository'))).toBe(false)
  })
})

// Horloge simulée : `sleep` avance `now`, aucun test n'attend vraiment.
function harness(overrides = {}) {
  let time = 0
  const github = {
    activateAutoMerge: vi.fn().mockResolvedValue(undefined),
    readPullRequest: vi.fn().mockResolvedValue(pullRequest()),
    readChecks: vi.fn().mockResolvedValue(checksOf()),
    merge: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
  const run = () =>
    enableAutoMerge({
      github,
      now: () => time,
      sleep: async (ms) => {
        time += ms
      },
      log: () => {},
    })
  return { github, run, elapsed: () => time }
}

describe('enableAutoMerge', () => {
  it('activates native auto-merge right away on a BLOCKED PR, without merging', async () => {
    const { github, run, elapsed } = harness({
      readPullRequest: vi.fn().mockResolvedValue(pullRequest({ mergeState: 'BLOCKED' })),
    })
    expect(await run()).toBe('enabled')
    expect(elapsed()).toBe(0)
    expect(github.merge).not.toHaveBeenCalled()
  })

  it('never merges an UNSTABLE PR whose non-required check failed, from the first turn', async () => {
    const { github, run } = harness({
      readChecks: vi.fn().mockResolvedValue(checksOf({ checkRuns: [check('visual', 'failure')] })),
    })
    await expect(run()).rejects.toThrow('visual')
    expect(github.merge).not.toHaveBeenCalled()
    expect(github.activateAutoMerge).not.toHaveBeenCalled()
  })

  it('waits for the other checks, then merges the verified SHA', async () => {
    const { github, run, elapsed } = harness({
      readChecks: vi
        .fn()
        .mockResolvedValueOnce(checksOf({ checkRuns: [running('visual')] }))
        .mockResolvedValue(checksOf()),
    })
    expect(await run()).toBe('merged')
    expect(elapsed()).toBeGreaterThan(0)
    expect(github.merge).toHaveBeenCalledExactlyOnceWith(SHA)
  })

  it('re-reads the PR right before merging and stops if the label is gone', async () => {
    const { github, run } = harness({
      readPullRequest: vi
        .fn()
        .mockResolvedValueOnce(pullRequest())
        .mockResolvedValue(pullRequest({ labels: [] })),
    })
    expect(await run()).toBe('stopped')
    expect(github.merge).not.toHaveBeenCalled()
  })

  it('never merges a head that moved between the checks and the merge', async () => {
    const { github, run } = harness({
      readPullRequest: vi
        .fn()
        .mockResolvedValueOnce(pullRequest())
        .mockResolvedValue(pullRequest({ headSha: OTHER_SHA, mergeState: 'BLOCKED' })),
    })
    expect(await run()).toBe('enabled')
    expect(github.merge).not.toHaveBeenCalled()
    expect(github.activateAutoMerge).toHaveBeenCalledWith(
      expect.objectContaining({ headSha: OTHER_SHA }),
    )
  })

  it('keeps waiting when the retried activation is refused as unstable again', async () => {
    const { github, run } = harness({
      readPullRequest: vi
        .fn()
        .mockResolvedValueOnce(pullRequest({ mergeState: 'BLOCKED' }))
        .mockResolvedValue(pullRequest()),
      activateAutoMerge: vi.fn().mockRejectedValue(new Error(UNSTABLE_ERROR)),
    })
    expect(await run()).toBe('merged')
    expect(github.activateAutoMerge).toHaveBeenCalledTimes(1)
  })

  it('fails when the retried activation is refused for another reason', async () => {
    const { run } = harness({
      readPullRequest: vi.fn().mockResolvedValue(pullRequest({ mergeState: 'BLOCKED' })),
      activateAutoMerge: vi.fn().mockRejectedValue(new Error('Resource not accessible')),
    })
    await expect(run()).rejects.toThrow('Resource not accessible')
  })

  it('retries on the next turn after a passing network error', async () => {
    const { run } = harness({
      readChecks: vi
        .fn()
        .mockRejectedValueOnce(new Error('HTTP 502'))
        .mockResolvedValue(checksOf()),
    })
    expect(await run()).toBe('merged')
  })

  it('re-verifies everything before retrying a merge cut by a network error', async () => {
    const { github, run } = harness({
      merge: vi.fn().mockRejectedValueOnce(new Error('HTTP 502')).mockResolvedValue(undefined),
    })
    expect(await run()).toBe('merged')
    expect(github.merge).toHaveBeenCalledTimes(2)
    expect(github.readChecks).toHaveBeenCalledTimes(2)
  })

  it('fails within 20 minutes when the API never answers', async () => {
    const { run, elapsed } = harness({
      readPullRequest: vi.fn().mockRejectedValue(new Error('HTTP 502')),
    })
    await expect(run()).rejects.toThrow(/20 minutes.*HTTP 502/)
    expect(elapsed()).toBeLessThanOrEqual(20 * 60 * 1000)
  })

  it('fails within 20 minutes when a check never ends', async () => {
    const { github, run, elapsed } = harness({
      readChecks: vi.fn().mockResolvedValue(checksOf({ checkRuns: [running('visual')] })),
    })
    await expect(run()).rejects.toThrow(/20 minutes.*visual/)
    expect(elapsed()).toBeLessThanOrEqual(20 * 60 * 1000)
    expect(github.merge).not.toHaveBeenCalled()
  })

  it('surfaces a refused merge, unless the PR was merged in the meantime', async () => {
    const refused = harness({ merge: vi.fn().mockRejectedValue(new Error('not mergeable')) })
    await expect(refused.run()).rejects.toThrow('not mergeable')

    const alreadyMerged = harness({
      merge: vi.fn().mockRejectedValue(new Error('not mergeable')),
      readPullRequest: vi
        .fn()
        .mockResolvedValueOnce(pullRequest())
        .mockResolvedValueOnce(pullRequest())
        .mockResolvedValue(pullRequest({ state: 'MERGED' })),
    })
    expect(await alreadyMerged.run()).toBe('merged')
  })
})

describe('createGitHub', () => {
  it('activates auto-merge through the mutation, never `gh pr merge --auto`', async () => {
    const gh = vi.fn().mockReturnValue('')
    await createGitHub({ gh, repo: 'o/r', number: '7' }).activateAutoMerge(pullRequest())
    const [args] = gh.mock.calls[0]
    expect(args.slice(0, 2)).toEqual(['api', 'graphql'])
    expect(args).toContain(`sha=${SHA}`)
  })

  it('pins the squash merge to the verified SHA', async () => {
    const gh = vi.fn().mockReturnValue('')
    await createGitHub({ gh, repo: 'o/r', number: '7' }).merge(SHA)
    expect(gh).toHaveBeenCalledWith([
      'pr',
      'merge',
      '7',
      '--repo',
      'o/r',
      '--squash',
      '--match-head-commit',
      SHA,
    ])
  })

  it('reads every page of runs, check-runs and statuses', async () => {
    const lines = (...items) => items.map((item) => JSON.stringify(item)).join('\n') + '\n'
    const gh = vi.fn((args) => {
      const path = args.find((arg) => arg.startsWith('repos/'))
      if (path.includes('/actions/runs')) return lines(RUNS[0], RUNS[1])
      if (path.includes('/check-runs')) return lines(check('test'), check('visual'))
      return ''
    })
    const checks = await createGitHub({ gh, repo: 'o/r', number: '7' }).readChecks(SHA)
    expect(checks).toEqual({
      sha: SHA,
      runs: [RUNS[0], RUNS[1]],
      checkRuns: [check('test'), check('visual')],
      statuses: [],
    })
    for (const [args] of gh.mock.calls) expect(args).toContain('--paginate')
  })
})
