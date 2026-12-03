const POINTS = new Intl.NumberFormat('fr-FR')

/**
 * A number of points as the table reads it: thousands set apart by a space
 * (`1 600`, `-1 000`), the same on the score strip, the grid, the preview and
 * the button that records the turn.
 */
export function formatPoints(points: number): string {
  return POINTS.format(points)
}
