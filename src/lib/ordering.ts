import type { NoteRow } from '../types/database';

const STEP = 1000;

/**
 * Computes a new fractional sort_order (descending list: index 0 has highest value)
 * when moving an active note from `fromIndex` to `toIndex`, updating only one row.
 */
export function computeMovedSortOrder(
  activeNotes: NoteRow[],
  fromIndex: number,
  toIndex: number,
): number | null {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= activeNotes.length ||
    toIndex >= activeNotes.length ||
    fromIndex === toIndex
  ) {
    return null;
  }

  const remaining = activeNotes.filter((_, idx) => idx !== fromIndex);
  const prev = toIndex > 0 ? remaining[toIndex - 1] : undefined;
  const next = toIndex < remaining.length ? remaining[toIndex] : undefined;

  if (!prev && !next) {
    return Date.now();
  }
  if (!prev && next) {
    return next.sort_order + STEP;
  }
  if (prev && !next) {
    return prev.sort_order - STEP;
  }
  if (prev && next) {
    if (prev.sort_order === next.sort_order) {
      return prev.sort_order + 0.5;
    }
    return (prev.sort_order + next.sort_order) / 2;
  }

  return Date.now();
}
