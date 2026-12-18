/** Wooden parallettes ("מקבילונים"), never the dip bars of the rack ("מקבילים"). */
const PARALLETTES_RE = /מקבילונ|parall?ettes?/i

/** True when the exercise is done on the wooden parallettes. */
export function isParalletteExercise(name: string): boolean {
  return PARALLETTES_RE.test(name)
}
