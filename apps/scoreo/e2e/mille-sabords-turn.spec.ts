import { expect, test, type Page } from '@playwright/test'
import { chooseGame, startMatch } from './helpers/match'
import { addPlayer } from './helpers/players'

/**
 * A 1000 Sabords turn, played on a phone without scrolling (#698): whose turn
 * and the totals on top, the dice right under them, and the button that records
 * the hand pinned at the bottom with what it is worth. The full table is one tap
 * away, in a sheet; on a wide screen it also stays beside the turn.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate('window.localStorage.clear()')
  await page.reload()
})

async function openSabords(page: Page) {
  const alice = `Alice ${Date.now()}`
  const bob = `Bob ${Date.now()}`
  await addPlayer(page, alice)
  await addPlayer(page, bob)
  await startMatch(page, [alice, bob])
  await chooseGame(page, '1000 Sabords')
  await page.getByRole('dialog').getByRole('button', { name: 'Start match' }).click()
  return { alice, bob }
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 412, height: 915 } })

  test('plays a turn without scrolling, the table in a sheet', async ({ page }) => {
    const { alice, bob } = await openSabords(page)

    const strip = page.getByRole('region', { name: 'Scores' })
    await expect(strip).toContainText('Au tour de')
    await expect(strip).toContainText(alice)
    await expect(strip).toContainText('Tour 1')
    // The table no longer comes before the turn.
    await expect(page.getByRole('region', { name: 'Tableau de bord' })).toBeHidden()

    const record = page.getByRole('button', { name: /^Valider/ })
    await expect(record).toBeDisabled()
    for (let i = 0; i < 6; i++) {
      await page.getByRole('button', { name: 'Ajouter un Diamant' }).click()
    }
    // Six diamonds: 600 for the faces, 1000 for the set.
    await expect(record).toHaveText(/Valider · 1\s600 pts/)
    await expect(record).toBeInViewport()
    await record.click()

    await expect(strip).toContainText(bob)
    await expect(strip.getByRole('listitem').first()).toContainText(/1\s600/)

    await page.getByRole('button', { name: 'Voir le tableau des tours' }).click()
    const sheet = page.getByRole('dialog', { name: 'Tableau des tours' })
    await expect(sheet.getByRole('row', { name: /Tour 1/ })).toContainText(/1\s600/)
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    // The backdrop closes it too: tapped above the sheet, over the turn.
    await page.getByRole('button', { name: 'Voir le tableau des tours' }).click()
    await expect(sheet).toBeVisible()
    await page.locator('.sc-sheet-scrim').click({ position: { x: 20, y: 20 } })
    await expect(sheet).toBeHidden()

    // Quick entry: the typed score, captain included, rides on the same button.
    await page.getByRole('tab', { name: /Saisie rapide/ }).click()
    await page.getByRole('spinbutton', { name: 'Score', exact: true }).fill('200')
    await page.getByRole('button', { name: '×2' }).click()
    await page.getByRole('button', { name: /^Valider · 400 pts$/ }).click()

    // Both players have played round 1: the badge names the round starting.
    await expect(strip).toContainText('Tour 2')
  })

  test('ends and abandons from the quiet row under the turn', async ({ page }) => {
    await openSabords(page)
    await page.getByRole('button', { name: 'Abandonner' }).click()
    await expect(page.getByRole('dialog', { name: 'Abandonner la partie ?' })).toBeVisible()
    await page.getByRole('button', { name: 'Continuer à jouer' }).click()

    await page.getByRole('tab', { name: /Saisie rapide/ }).click()
    await page.getByRole('spinbutton', { name: 'Score', exact: true }).fill('300')
    await page.getByRole('button', { name: /^Valider/ }).click()
    await page.getByRole('button', { name: 'Terminer la partie' }).click()
    await expect(page.getByText('🏁 Partie terminée')).toBeVisible()
  })
})

test('on a wide screen, the full table stays beside the turn', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await openSabords(page)
  await expect(page.getByRole('region', { name: 'Tableau de bord' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Scores' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Valider/ })).toBeInViewport()
})
