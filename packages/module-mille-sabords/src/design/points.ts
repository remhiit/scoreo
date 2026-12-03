const POINTS = new Intl.NumberFormat('fr-FR')

/**
 * A number of points as the table reads it: thousands set apart by a space
 * (`1 600`, `-1 000`), the same on the score strip, the grid, the preview and
 * the button that records the turn.
 */
export function formatPoints(points: number): string {
  return POINTS.format(points)
}

/**
 * The same, inside a sentence the scoring engine wrote (`… = -1600 pts par
 * adversaire`): the engine stays as ported, checked against the Kotlin oracle,
 * and its numbers are formatted only on their way to the screen. Numbers under
 * a thousand are left as written — formatting would not change them.
 */
export function formatPointsIn(text: string): string {
  return text.replace(/-?\d{4,}/g, (nombre) => formatPoints(Number(nombre)))
}
