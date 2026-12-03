/**
 * 1000 Sabords' game pieces: what the design system has no component for. The
 * only place in this package that writes `className` and CSS — see
 * doc/adr/0036-modules-wear-scoreo-look.md (ADR-0036), game pieces in `src/design/`.
 */
export { DieCounter, type DieCounterProps } from './DieCounter'
export { ModuleRoot } from './ModuleRoot'
export { formatPoints, formatPointsIn } from './points'
export { ScorePreview, type PreviewTone, type ScorePreviewProps } from './ScorePreview'
export {
  ScoreTable,
  type CellTone,
  type ScoreCell,
  type ScoreTableProps,
  type TotalTone,
} from './ScoreTable'
