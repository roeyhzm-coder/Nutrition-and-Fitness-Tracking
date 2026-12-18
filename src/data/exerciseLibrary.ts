/**
 * Exercise Library ("מאגר תרגילים"): curated home calisthenics & streetlifting
 * catalog (Power Tower / pull-up + dip station, weight belt, dumbbells,
 * wooden parallettes,
 * floor / wall only — no gym machines) plus the user's own custom exercises
 * (lib/exerciseLibraryStore, synced inside `consistency_day_marks`).
 *
 * Taxonomy: every entry has an explicit `muscleGroup` (primary muscle +
 * movement pattern); its `workoutType` (משיכה / דחיפה / רגליים / ליבה)
 * follows from it. The swap picker's "מתאימים להחלפה" lists ONLY entries
 * with the same workoutType AND muscleGroup.
 *
 * Every entry carries a guaranteed Stickman figure (`svgKey`) derived from the
 * name, so a swapped-in exercise renders exactly like a plan exercise.
 */
import { exerciseFigureKind, type ExerciseFigureKind } from '../components/ExerciseStickmanSvg'
import type { EffortTag, Exercise, ExerciseMetric } from '../lib/types'

export type WorkoutType = 'pull' | 'push' | 'legs' | 'core'

export type MuscleGroup =
  | 'pull_vertical'
  | 'pull_horizontal'
  | 'biceps'
  | 'pull_grip_hang'
  | 'push_horizontal'
  | 'push_vertical'
  | 'delts_lateral'
  | 'triceps'
  | 'legs_quad'
  | 'legs_hinge'
  | 'legs_calves'
  | 'core_flexion'
  | 'core_rotation'
  | 'skill_balance'

export const WORKOUT_TYPES: readonly WorkoutType[] = ['pull', 'push', 'legs', 'core']

export const WORKOUT_TYPE_LABEL: Readonly<Record<WorkoutType, string>> = {
  pull: 'משיכה',
  push: 'דחיפה',
  legs: 'רגליים',
  core: 'ליבה',
}

export const MUSCLE_GROUP_META: Readonly<Record<MuscleGroup, { workoutType: WorkoutType; label: string }>> = {
  pull_vertical: { workoutType: 'pull', label: 'משיכה אנכית · גב רחב' },
  pull_horizontal: { workoutType: 'pull', label: 'משיכה אופקית · גב אמצעי' },
  biceps: { workoutType: 'pull', label: 'יד קדמית ואמות' },
  pull_grip_hang: { workoutType: 'pull', label: 'תלייה ואחיזה' },
  push_horizontal: { workoutType: 'push', label: 'דחיפה אופקית · חזה' },
  push_vertical: { workoutType: 'push', label: 'דחיפה אנכית · כתפיים' },
  delts_lateral: { workoutType: 'push', label: 'כתף צדדית' },
  triceps: { workoutType: 'push', label: 'יד אחורית' },
  legs_quad: { workoutType: 'legs', label: 'רגליים · ארבע-ראשי וישבן' },
  legs_hinge: { workoutType: 'legs', label: 'רגליים · המסטרינג וישבן' },
  legs_calves: { workoutType: 'legs', label: 'תאומים' },
  core_flexion: { workoutType: 'core', label: 'ליבה ובטן' },
  core_rotation: { workoutType: 'core', label: 'אלכסונים וליבה' },
  skill_balance: { workoutType: 'core', label: 'שיווי משקל ומיומנות' },
}

/** Display order (library sections, custom-exercise form). */
export const MUSCLE_GROUPS = Object.keys(MUSCLE_GROUP_META) as MuscleGroup[]

/** Default muscle label for a new custom exercise of this group. */
export const MUSCLE_GROUP_DEFAULT_LABEL: Readonly<Record<MuscleGroup, string>> = {
  pull_vertical: 'גב רחב ויד קדמית',
  pull_horizontal: 'גב אמצעי',
  biceps: 'יד קדמית ואמות',
  pull_grip_hang: 'אחיזה ואמות',
  push_horizontal: 'חזה ויד אחורית',
  push_vertical: 'כתפיים',
  delts_lateral: 'כתף צידית',
  triceps: 'יד אחורית',
  legs_quad: 'ארבע-ראשי וישבן',
  legs_hinge: 'המסטרינג וישבן',
  legs_calves: 'תאומים',
  core_flexion: 'בטן',
  core_rotation: 'אלכסונים',
  skill_balance: 'שיווי משקל וליבה',
}

/** Pre-taxonomy custom entries stored a coarse `category`: its closest group. */
export const LEGACY_CATEGORY_GROUP: Readonly<Record<string, MuscleGroup>> = {
  pull_vertical: 'pull_vertical',
  pull_horizontal: 'pull_horizontal',
  push_horizontal: 'push_horizontal',
  push_vertical: 'push_vertical',
  legs: 'legs_quad',
  biceps: 'biceps',
  triceps: 'triceps',
  core: 'core_flexion',
  skill_hold: 'skill_balance',
}

export type LibraryEquipment = 'משקל גוף' | 'חגורת משקל' | 'משקולות יד' | 'קיר / משקל גוף' | 'מקבילונים מעץ'

export const LIBRARY_EQUIPMENT: readonly LibraryEquipment[] = ['משקל גוף', 'חגורת משקל', 'משקולות יד', 'קיר / משקל גוף', 'מקבילונים מעץ']

/** Extra search words per equipment (English names people type). */
const EQUIPMENT_KEYWORDS: Partial<Record<LibraryEquipment, string>> = { 'מקבילונים מעץ': 'parallettes parallette' }

export type LibraryExercise = {
  id: string
  /** Clear Hebrew name (the name written into the plan). */
  name: string
  /** Short English subtitle. */
  englishName?: string
  muscleGroup: MuscleGroup
  /** Other groups of the same workout type this exercise is a full swap match for. */
  alsoMatches?: readonly MuscleGroup[]
  workoutType: WorkoutType
  /** Hebrew workout-type label (משיכה / דחיפה / רגליים / ליבה). */
  groupLabel: string
  muscleLabel: string
  equipment: LibraryEquipment
  defaultSets: number
  defaultReps: string
  defaultRest: string
  /** Free-text load, e.g. '20 ק"ג' (bodyweight when unset). */
  defaultWeight?: string
  /** Numeric per-set load in kg (weighted entries), null = bodyweight. */
  defaultWeightKg?: number | null
  effortTag?: EffortTag
  cue?: string
  metric?: ExerciseMetric
  svgKey: ExerciseFigureKind
  /** True for the user's own exercises. */
  custom?: boolean
}

/** Raw entry: everything derived (type, labels, figure) is filled in. */
export type LibrarySeed = Omit<LibraryExercise, 'workoutType' | 'groupLabel' | 'svgKey'>
type Seed = LibrarySeed

/** Resolve the derived fields (type, group label, figure) of a raw entry. */
export function toLibraryExercise(seed: LibrarySeed): LibraryExercise {
  const lookup = `${seed.name} ${seed.englishName ?? ''}`
  const byName = exerciseFigureKind(seed.name)
  const workoutType = MUSCLE_GROUP_META[seed.muscleGroup].workoutType
  return {
    ...seed,
    workoutType,
    groupLabel: WORKOUT_TYPE_LABEL[workoutType],
    svgKey: byName !== 'generic' ? byName : exerciseFigureKind(lookup),
  }
}

const BW: LibraryEquipment = 'משקל גוף'
const BELT: LibraryEquipment = 'חגורת משקל'
const DB: LibraryEquipment = 'משקולות יד'
const WALL: LibraryEquipment = 'קיר / משקל גוף'
const PARALLETTES: LibraryEquipment = 'מקבילונים מעץ'

const SEED: readonly Seed[] = [
  // ── משיכה אנכית · גב רחב (pull_vertical) ──────────────────────────────────────────────
  { id: 'lib-pullups', name: 'מתח בנים', englishName: 'Weighted Pull-ups', muscleGroup: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BELT, defaultSets: 3, defaultReps: '5-6', defaultRest: '2-3 דקות', defaultWeight: '15 ק"ג', defaultWeightKg: 15, effortTag: 'peak_strength', cue: 'שליטה מלאה ועצירה קצרה למעלה' },
  { id: 'lib-weighted-chin', name: 'מתח בסופינציה עם משקל', englishName: 'Weighted Chin-ups', muscleGroup: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BELT, defaultSets: 3, defaultReps: '4-6', defaultRest: '2-3 דקות', defaultWeight: '20 ק"ג', defaultWeightKg: 20, effortTag: 'peak_strength', cue: 'אחיזה תחתית (כפות ידיים אליך), סנטר מעל המוט בשליטה מלאה' },
  { id: 'lib-wide-pull', name: 'מתח באחיזה רחבה', englishName: 'Wide-Grip Pull-ups', muscleGroup: 'pull_vertical', muscleLabel: 'גב רחב', equipment: BW, defaultSets: 3, defaultReps: '6-8', defaultRest: '2 דקות', cue: 'מרפקים למטה ולצדדים, חזה אל המוט' },
  { id: 'lib-ctb', name: 'מתח חזה מתפרץ (Chest To Bar)', englishName: 'Chest-to-Bar Pull-ups', muscleGroup: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BW, defaultSets: 3, defaultReps: '4-6', defaultRest: '2 דקות', effortTag: 'explosive', cue: 'משיכה מתפרצת עד שהחזה נוגע במוט' },
  { id: 'lib-high-pull', name: 'מתח מתפרץ גבוה (High Pull-ups)', englishName: 'High Pull-ups', muscleGroup: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BW, defaultSets: 3, defaultReps: '4', defaultRest: '2-3 דקות', effortTag: 'explosive', cue: 'משיכה מתפרצת לגובה בטן עליונה, ירידה בשליטה' },
  { id: 'lib-muscle-up', name: 'מתח עליית כוח (Muscle-Up / Negative MU)', englishName: 'Muscle-Up', muscleGroup: 'pull_vertical', muscleLabel: 'גב רחב ויד אחורית', equipment: BW, defaultSets: 3, defaultReps: '3', defaultRest: '3 דקות', effortTag: 'explosive', cue: 'משיכה מתפרצת לבטן תחתונה, מעבר מהיר של פרקי הידיים' },
  { id: 'lib-archer-pull', name: 'מתח קשת (Archer Pull-ups)', englishName: 'Archer Pull-ups', muscleGroup: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BW, defaultSets: 3, defaultReps: '4-6 לכל צד', defaultRest: '2-3 דקות', effortTag: 'peak_strength', cue: 'היד העובדת מושכת, היד השנייה ישרה ורק מייצבת' },
  { id: 'lib-commando', name: 'מתח קומנדו (Commando Pull-ups)', englishName: 'Commando Pull-ups', muscleGroup: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BW, defaultSets: 3, defaultReps: '4-6 לכל צד', defaultRest: '2 דקות', cue: 'אחיזה צמודה לאורך המוט, הראש עובר לסירוגין מכל צד' },
  { id: 'lib-oac-ecc', name: 'ירידה איטית ביד אחת (OAC Eccentrics)', englishName: 'One-Arm Chin-Up Eccentrics', muscleGroup: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BW, defaultSets: 3, defaultReps: "3 לכל צד (5 שנ' ירידה)", defaultRest: '3 דקות', effortTag: 'peak_strength', cue: 'עלייה בשתי ידיים, ירידה של 5 שניות ביד אחת' },
  { id: 'lib-sbd', name: 'מקבילים על מוט ישר (Straight Bar Dips)', englishName: 'Straight Bar Dips', muscleGroup: 'push_horizontal', muscleLabel: 'חזה ויד אחורית', equipment: BW, defaultSets: 3, defaultReps: '6-8', defaultRest: '2 דקות', cue: 'מעבר עליית הכוח: כתפיים מעל המוט, ירידה עד הבטן העליונה' },

  // ── משיכה אופקית / גב אמצעי ───────────────────────────────────
  { id: 'lib-db-row', name: 'חתירה ביד אחת עם משקולת יד (Single-Arm Dumbbell Row)', englishName: 'Single-Arm Dumbbell Row', muscleGroup: 'pull_horizontal', muscleLabel: 'גב אמצעי', equipment: DB, defaultSets: 3, defaultReps: '8-10 לכל יד', defaultRest: '1.5-2 דקות', defaultWeight: '16 ק"ג', defaultWeightKg: 16, effortTag: 'controlled_volume', cue: 'משיכה צמודה למותן, עצירה קצרה בשיא הכיווץ' },
  { id: 'lib-bent-row', name: 'חתירה כפולה בהטיה עם משקולות (Bent-Over DB Row)', englishName: 'Bent-Over DB Row', muscleGroup: 'pull_horizontal', muscleLabel: 'גב אמצעי', equipment: DB, defaultSets: 3, defaultReps: '8-10', defaultRest: '1.5-2 דקות', defaultWeight: '14 ק"ג', defaultWeightKg: 14, cue: 'גב ישר, מרפקים לאחור לאורך הגוף' },
  { id: 'lib-inverted-row', name: 'חתירה הפוכה על מקבילים (Inverted Row)', englishName: 'Inverted Row', muscleGroup: 'pull_horizontal', muscleLabel: 'גב אמצעי', equipment: BW, defaultSets: 3, defaultReps: '10-12', defaultRest: '1.5 דקות', cue: 'גוף ישר כקרש, חזה אל המוט' },
  { id: 'lib-rear-delt', name: 'הרחקות כתף אחורית בהטיה (Rear Delt Fly)', englishName: 'Rear Delt Fly', muscleGroup: 'pull_horizontal', muscleLabel: 'כתף אחורית', equipment: DB, defaultSets: 3, defaultReps: '12-15', defaultRest: '1 דקה', defaultWeight: '4-6 ק"ג', defaultWeightKg: 5, cue: 'מרפקים רכים, משיכה לצדדים בלי תנופה' },

  // ── דחיפה אופקית / חזה ───────────────────────────────────────
  { id: 'lib-heavy-dips', name: 'מקבילים כבד (פירמידה הפוכה)', englishName: 'Heavy Weighted Dips', muscleGroup: 'push_horizontal', muscleLabel: 'חזה ויד אחורית', equipment: BELT, defaultSets: 3, defaultReps: '2 / 4 / 6', defaultRest: '3-4 דקות', defaultWeight: '25 / 20 / 15 ק"ג', defaultWeightKg: 25, effortTag: 'peak_strength', cue: 'כתפיים מטה, טווח מלא' },
  { id: 'lib-weighted-dips', name: 'מקבילים עם משקל (טווח מלא)', englishName: 'Weighted Dips', muscleGroup: 'push_horizontal', muscleLabel: 'חזה ויד אחורית', equipment: BELT, defaultSets: 3, defaultReps: '6-8', defaultRest: '2-3 דקות', defaultWeight: '10 ק"ג', defaultWeightKg: 10, effortTag: 'controlled_volume', cue: 'ירידה עד 90° במרפק ומטה, נעילה מלאה למעלה' },
  { id: 'lib-pseudo', name: 'שכיבות סמיכה פסאודו-פלאנש (Pseudo Planche Push-ups)', englishName: 'Pseudo Planche Push-ups', muscleGroup: 'push_horizontal', muscleLabel: 'חזה וכתף קדמית', equipment: BW, defaultSets: 2, defaultReps: '6-8', defaultRest: '2 דקות', effortTag: 'peak_strength', cue: 'הישענות מקסימלית קדימה, ידיים מול המותן' },
  { id: 'lib-explosive-decline', name: 'שכיבות סמיכה מתפרצות בשיפוע שלילי (ניתוק מלא)', englishName: 'Explosive Decline Push-ups', muscleGroup: 'push_horizontal', muscleLabel: 'חזה עליון ויד אחורית', equipment: BW, defaultSets: 2, defaultReps: '6-8', defaultRest: '2 דקות', effortTag: 'explosive', cue: 'ניתוק מלא של הידיים מהרצפה' },
  { id: 'lib-diamond', name: 'שכיבות סמיכה יהלום (Diamond Push-ups)', englishName: 'Diamond Push-ups', muscleGroup: 'push_horizontal', muscleLabel: 'יד אחורית וחזה', equipment: BW, defaultSets: 3, defaultReps: '10-15', defaultRest: '1.5 דקות', cue: 'ידיים צמודות ביהלום, מרפקים צמודים לגוף' },
  { id: 'lib-archer-push', name: 'שכיבות סמיכה קשת (Archer Push-ups)', englishName: 'Archer Push-ups', muscleGroup: 'push_horizontal', muscleLabel: 'חזה ויד אחורית', equipment: BW, defaultSets: 3, defaultReps: '5-8 לכל צד', defaultRest: '2 דקות', cue: 'היד העובדת כפופה, השנייה ישרה לצד' },
  { id: 'lib-weighted-pushup', name: 'שכיבות סמיכה עם משקל / שיפוע שלילי', englishName: 'Weighted / Decline Push-ups', muscleGroup: 'push_horizontal', muscleLabel: 'חזה ויד אחורית', equipment: BELT, defaultSets: 3, defaultReps: '8-12', defaultRest: '1.5-2 דקות', cue: 'גוף ישר, חזה עד הרצפה' },

  // ── דחיפה אנכית / כתפיים ─────────────────────────────────────
  { id: 'lib-db-press', name: 'לחיצת כתפיים עם משקולות יד', englishName: 'Dumbbell Shoulder Press', muscleGroup: 'push_vertical', muscleLabel: 'כתפיים', equipment: DB, defaultSets: 3, defaultReps: '8-10', defaultRest: '2 דקות', defaultWeight: '14 ק"ג', defaultWeightKg: 14, cue: 'ליבה נעולה, לחיצה ישרה מעל הראש' },
  { id: 'lib-wall-hspu-neg', name: 'Wall HSPU שלילי איטי', englishName: 'Negative Wall HSPU', muscleGroup: 'push_vertical', muscleLabel: 'כתפיים ויד אחורית', equipment: WALL, defaultSets: 3, defaultReps: '5', defaultRest: '2-3 דקות', effortTag: 'peak_strength', cue: 'ירידה של 5 שניות עד הראש' },
  { id: 'lib-ctw-hspu', name: 'Wall HSPU טווח מלא, חזה לקיר (Full Chest-to-Wall HSPU)', englishName: 'Chest-to-Wall HSPU', muscleGroup: 'push_vertical', muscleLabel: 'כתפיים ויד אחורית', equipment: WALL, defaultSets: 3, defaultReps: '3-5', defaultRest: '3 דקות', effortTag: 'peak_strength', cue: 'גוף ישר מול הקיר, טווח מלא' },
  { id: 'lib-elevated-pike', name: 'לחיצת כתפיים Pike ברגליים מוגבהות (Elevated Pike Push-ups)', englishName: 'Elevated Pike Push-ups', muscleGroup: 'push_vertical', muscleLabel: 'כתפיים', equipment: BW, defaultSets: 3, defaultReps: '5-8', defaultRest: '2 דקות', effortTag: 'peak_strength', cue: 'אגן גבוה, ראש עובר אל מעבר לקו הידיים' },
  { id: 'lib-arnold', name: 'לחיצת ארנולד עם משקולות יד (Arnold Press)', englishName: 'Arnold Press', muscleGroup: 'push_vertical', muscleLabel: 'כתפיים', equipment: DB, defaultSets: 3, defaultReps: '8-10', defaultRest: '1.5-2 דקות', defaultWeight: '12 ק"ג', defaultWeightKg: 12, cue: 'סיבוב כפות הידיים בזמן הלחיצה' },
  { id: 'lib-lateral', name: 'הרחקות לצדדים (Lateral Raises)', englishName: 'Lateral Raises', muscleGroup: 'delts_lateral', muscleLabel: 'כתף צידית', equipment: DB, defaultSets: 3, defaultReps: '10-12', defaultRest: '1 דקה', defaultWeight: '6-8 ק"ג', defaultWeightKg: 6, cue: 'מרפק מוביל, עצירה בגובה הכתף' },

  // ── רגליים ──────────────────────────────────────────────────
  { id: 'lib-bulgarian', name: 'סקוואט בולגרי עם משקולות יד', englishName: 'Bulgarian Split Squat', muscleGroup: 'legs_quad', muscleLabel: 'ארבע-ראשי וישבן', equipment: DB, defaultSets: 3, defaultReps: '6-8 לכל רגל', defaultRest: '2 דקות', defaultWeight: '8-10 ק"ג בכל יד', defaultWeightKg: 8, effortTag: 'peak_strength', cue: 'ברך קדמית מעל כף הרגל, ירידה עמוקה' },
  { id: 'lib-sl-rdl', name: 'דדליפט רומני ברגל אחת (Single-Leg RDL)', englishName: 'Single-Leg RDL', muscleGroup: 'legs_hinge', muscleLabel: 'המסטרינג וישבן', equipment: DB, defaultSets: 3, defaultReps: '8 לכל רגל', defaultRest: '1.5-2 דקות', defaultWeight: '12 ק"ג', defaultWeightKg: 12, cue: 'גב ישר, אגן נשאר ישר לרצפה' },
  { id: 'lib-reverse-lunge', name: 'לאנג׳ים אחוריים עם משקולות', englishName: 'Reverse Lunges', muscleGroup: 'legs_quad', muscleLabel: 'ארבע-ראשי וישבן', equipment: DB, defaultSets: 3, defaultReps: '8-10 לכל רגל', defaultRest: '1.5-2 דקות', defaultWeight: '10 ק"ג בכל יד', defaultWeightKg: 10, cue: 'צעד אחורה, ברך אחורית כמעט נוגעת ברצפה' },
  { id: 'lib-goblet', name: 'גובלט סקוואט (Goblet Squat)', englishName: 'Goblet Squat', muscleGroup: 'legs_quad', muscleLabel: 'ארבע-ראשי וישבן', equipment: DB, defaultSets: 3, defaultReps: '10-12', defaultRest: '1.5-2 דקות', defaultWeight: '20 ק"ג', defaultWeightKg: 20, cue: 'משקולת צמודה לחזה, חזה גבוה' },
  { id: 'lib-pistol', name: 'פיסטול סקוואט (Pistol Squat / Assisted)', englishName: 'Pistol Squat', muscleGroup: 'legs_quad', muscleLabel: 'ארבע-ראשי וישבן', equipment: BW, defaultSets: 3, defaultReps: '5 לכל רגל', defaultRest: '2 דקות', cue: 'רגל חופשית ישרה קדימה, ירידה בשליטה' },
  { id: 'lib-calf', name: 'הרמות תאומים ברגל אחת', englishName: 'Single-Leg Calf Raises', muscleGroup: 'legs_calves', muscleLabel: 'תאומים', equipment: DB, defaultSets: 3, defaultReps: '12-15 לכל רגל', defaultRest: '1 דקה', cue: 'עלייה מלאה על הבהונות, ירידה איטית' },
  { id: 'lib-sl-wallsit', name: 'וול-סיט ברגל אחת', englishName: 'Single-Leg Wall Sit', muscleGroup: 'legs_quad', muscleLabel: 'ארבע-ראשי', equipment: WALL, defaultSets: 3, defaultReps: '30 שניות לכל רגל', defaultRest: '1 דקה', metric: 'seconds', cue: 'ירך מקבילה לרצפה, גב צמוד לקיר' },

  // ── ידיים ───────────────────────────────────────────────────
  { id: 'lib-hammer', name: 'כפיפות פטיש / Zottman Curls', englishName: 'Hammer / Zottman Curls', muscleGroup: 'biceps', muscleLabel: 'יד קדמית ואמות', equipment: DB, defaultSets: 3, defaultReps: '8-10', defaultRest: '1-2 דקות', defaultWeight: '12 ק"ג', defaultWeightKg: 12, cue: 'עלייה באחיזת פטיש, ירידה איטית באחיזה הפוכה' },
  { id: 'lib-incline-curl', name: 'כפיפת מרפקים בשיפוע + החזקה ב-90°', englishName: 'Incline Curl + 90° Hold', muscleGroup: 'biceps', muscleLabel: 'יד קדמית', equipment: DB, defaultSets: 3, defaultReps: '8-10', defaultRest: '1-2 דקות', defaultWeight: '10 ק"ג', defaultWeightKg: 10, cue: 'מרפק מאחורי הגוף, עצירה של 2 שניות ב-90°' },
  { id: 'lib-standing-curl', name: 'כפיפת מרפקים בעמידה עם משקולות', englishName: 'Standing Dumbbell Curl', muscleGroup: 'biceps', muscleLabel: 'יד קדמית', equipment: DB, defaultSets: 3, defaultReps: '10-12', defaultRest: '1 דקה', defaultWeight: '10 ק"ג', defaultWeightKg: 10, cue: 'מרפקים צמודים, בלי תנופה' },
  { id: 'lib-skull', name: 'Skull Crushers עם משקולות', englishName: 'Dumbbell Skull Crushers', muscleGroup: 'triceps', muscleLabel: 'יד אחורית', equipment: DB, defaultSets: 3, defaultReps: '10-12', defaultRest: '1-2 דקות', defaultWeight: '8 ק"ג', defaultWeightKg: 8, cue: 'מרפקים מכוונים לתקרה, ירידה אל המצח' },
  { id: 'lib-oh-ext', name: 'פשיטת מרפקים מעל הראש עם משקולת אחת (Overhead Triceps Extension)', englishName: 'Overhead Triceps Extension', muscleGroup: 'triceps', muscleLabel: 'יד אחורית', equipment: DB, defaultSets: 3, defaultReps: '10-12', defaultRest: '1 דקה', defaultWeight: '14 ק"ג', defaultWeightKg: 14, cue: 'מרפקים צמודים לראש, מתיחה מלאה למטה' },
  { id: 'lib-narrow-dips', name: 'מקבילים צרים ליד אחורית', englishName: 'Narrow Triceps Dips', muscleGroup: 'triceps', muscleLabel: 'יד אחורית', equipment: BW, defaultSets: 3, defaultReps: '10-12', defaultRest: '1.5 דקות', cue: 'גוף זקוף, מרפקים צמודים לאחור' },

  // ── ליבה ומיומנות ───────────────────────────────────────────
  { id: 'lib-wipers', name: 'וישרים על המוט (Hanging Windshield Wipers)', englishName: 'Hanging Windshield Wipers', muscleGroup: 'core_rotation', muscleLabel: 'ליבה ואלכסונים', equipment: BW, defaultSets: 3, defaultReps: '6-8', defaultRest: '1-2 דקות', cue: 'רגליים ישרות או ברכיים כפופות בשליטה' },
  { id: 'lib-b-stance-rdl', name: 'דדליפט רומני בעמידת B עם 2 משקולות (B-Stance RDL)', englishName: 'B-Stance RDL', muscleGroup: 'legs_hinge', muscleLabel: 'המסטרינג וישבן', equipment: 'משקולות יד', defaultSets: 3, defaultReps: '8', defaultRest: '2 דקות', cue: 'רוב המשקל על הרגל הקדמית, אגן אחורה, גב ישר' },
  { id: 'lib-incline-db-press', name: 'לחיצת חזה בשיפוע חיובי עם משקולות (30 מעלות)', englishName: 'Incline Dumbbell Press', muscleGroup: 'push_horizontal', muscleLabel: 'חזה עליון', equipment: 'משקולות יד', defaultSets: 3, defaultReps: '6-10', defaultRest: '2 דקות', cue: 'ספסל ב-30 מעלות, שכמות צמודות' },
  { id: 'lib-db-jump-squat', name: "ג'אמפ סקוואט עם משקולות יד (Dumbbell Jump Squat)", englishName: 'Dumbbell Jump Squat', muscleGroup: 'legs_quad', muscleLabel: 'ארבע-ראשי וישבן', equipment: 'משקולות יד', defaultSets: 3, defaultReps: '5', defaultRest: '2 דקות', cue: 'מהירות מקסימלית, נחיתה רכה' },
  { id: 'lib-heel-toe-pulls', name: 'משיכות עקבים/בהונות מהקיר בעמידת ידיים (Heel & Toe Pulls)', englishName: 'Heel & Toe Pulls', muscleGroup: 'skill_balance', muscleLabel: 'כתפיים ושיווי משקל', equipment: WALL, defaultSets: 6, defaultReps: '5-20 שניות', defaultRest: '1 דקה', metric: 'seconds', cue: 'גב לקיר, מנתקים את העקבים ומחזיקים באצבעות' },
  { id: 'lib-kick-up', name: 'תרגול עלייה בבעיטה ליד הקיר (Kick-up Practice)', englishName: 'Kick-up Practice', muscleGroup: 'skill_balance', muscleLabel: 'כתפיים ושיווי משקל', equipment: WALL, defaultSets: 10, defaultReps: '1', defaultRest: 'לפי הצורך', cue: 'בעיטה רכה, עצירה לפני הקיר' },
  { id: 'lib-frog-stretch', name: 'מתיחת צפרדע + נדנודי מקרבים (Frog Stretch)', englishName: 'Frog Stretch', muscleGroup: 'skill_balance', muscleLabel: 'מקרבים וגמישות', equipment: BW, defaultSets: 2, defaultReps: '10 נדנודים + 60 שניות', defaultRest: '1 דקה', cue: 'ברכיים רחבות, אגן נע לאחור בלי כאב' },
  { id: 'lib-pancake', name: 'ישיבה בפישוק עם הטיה קדימה (Pancake)', englishName: 'Pancake', muscleGroup: 'skill_balance', muscleLabel: 'מקרבים והמסטרינג', equipment: BW, defaultSets: 3, defaultReps: '45 שניות', defaultRest: '1 דקה', metric: 'seconds', cue: 'גב ארוך, הטיה מהאגן ולא מהגב' },
  { id: 'lib-ttb', name: 'הרמת רגליים ישרות למוט (Toes To Bar)', englishName: 'Toes To Bar', muscleGroup: 'core_flexion', muscleLabel: 'ליבה ומכופפי ירך', equipment: BW, defaultSets: 3, defaultReps: '8-10', defaultRest: '1-2 דקות', cue: 'בלי תנופה, רגליים ישרות עד המוט' },
  { id: 'lib-oa-hang', name: 'תלייה אקטיבית בשכמות ביד אחת', englishName: 'One-Arm Active Hang', muscleGroup: 'pull_grip_hang', muscleLabel: 'גב רחב ואחיזה', equipment: BW, defaultSets: 3, defaultReps: '15-20 שניות לכל יד', defaultRest: '1-2 דקות', metric: 'seconds', cue: 'שכמה אסופה למטה, Core מוחזק' },
  { id: 'lib-hollow', name: 'החזקת הולו (Hollow Body Hold)', englishName: 'Hollow Body Hold', muscleGroup: 'core_flexion', muscleLabel: 'ליבה', equipment: BW, defaultSets: 3, defaultReps: '30 שניות', defaultRest: '1 דקה', metric: 'seconds', cue: 'גב תחתון צמוד לרצפה' },
  { id: 'lib-lsit', name: 'החזקת L-Sit על מקבילים', englishName: 'L-Sit Hold', muscleGroup: 'skill_balance', muscleLabel: 'ליבה ומכופפי ירך', equipment: BW, defaultSets: 3, defaultReps: '15-20 שניות', defaultRest: '90 שניות', metric: 'seconds', cue: 'כתפיים דוחפות מטה, רגליים ישרות' },
  { id: 'lib-ctw-hs', name: 'עמידת ידיים חזה לקיר', englishName: 'Chest-to-Wall Handstand', muscleGroup: 'skill_balance', muscleLabel: 'כתפיים וליבה', equipment: WALL, defaultSets: 1, defaultReps: '60 שניות', defaultRest: '—', metric: 'seconds', cue: 'חזה לקיר, גוף ישר, ידיים נעולות' },
  { id: 'lib-rkc', name: 'פלאנק משוקלל / RKC Plank', englishName: 'Weighted / RKC Plank', muscleGroup: 'core_flexion', muscleLabel: 'ליבה', equipment: BELT, defaultSets: 3, defaultReps: '30 שניות', defaultRest: '1 דקה', metric: 'seconds', cue: 'ישבן וליבה מכווצים במקסימום' },

  // ── Added so every muscle group has ≥ 4 home-equipment alternatives ──
  // pull · biceps
  { id: 'lib-concentration', name: 'כפיפות ריכוז עם משקולת (Concentration Curl)', englishName: 'Concentration Curl', muscleGroup: 'biceps', muscleLabel: 'יד קדמית', equipment: DB, defaultSets: 3, defaultReps: '10-12', defaultRest: '1 דקה', defaultWeight: '10 ק"ג', defaultWeightKg: 10, cue: 'מרפק נשען על הירך, סחיטה מלאה למעלה' },
  // pull · grip & hang
  { id: 'lib-dead-hang', name: 'תלייה פסיבית בשתי ידיים (Dead Hang)', englishName: 'Dead Hang', muscleGroup: 'pull_grip_hang', muscleLabel: 'אחיזה ואמות', equipment: BW, defaultSets: 3, defaultReps: '30-45 שניות', defaultRest: '1 דקה', metric: 'seconds', cue: 'אחיזה מלאה, כתפיים משוחררות ומתיחה מלאה' },
  { id: 'lib-towel-hang', name: 'תלייה על מגבת (Towel Hang)', englishName: 'Towel Hang', muscleGroup: 'pull_grip_hang', muscleLabel: 'אחיזה ואמות', equipment: BW, defaultSets: 3, defaultReps: '20-30 שניות', defaultRest: '1.5 דקות', metric: 'seconds', cue: 'מגבת סביב המוט, אגרוף סגור וחזק' },
  { id: 'lib-farmer', name: 'החזקת משקולות כבדות (Farmer Hold)', englishName: 'Farmer Hold', muscleGroup: 'pull_grip_hang', muscleLabel: 'אחיזה ואמות', equipment: DB, defaultSets: 3, defaultReps: '30-40 שניות', defaultRest: '1.5 דקות', defaultWeight: '20 ק"ג', defaultWeightKg: 20, metric: 'seconds', cue: 'עמידה זקופה, כתפיים לאחור, אחיזה מקסימלית' },
  // push · lateral delts
  { id: 'lib-lean-lateral', name: 'הרחקות לצדדים בהטיה (Lean-Away Lateral Raise)', englishName: 'Lean-Away Lateral Raise', muscleGroup: 'delts_lateral', muscleLabel: 'כתף צידית', equipment: DB, defaultSets: 3, defaultReps: '10-12 לכל צד', defaultRest: '1 דקה', defaultWeight: '6 ק"ג', defaultWeightKg: 6, cue: 'יד אחת אוחזת במוט, גוף נוטה הצידה, הרמה עד גובה הכתף' },
  { id: 'lib-seated-lateral', name: 'הרחקות לצדדים בישיבה (Seated Lateral Raise)', englishName: 'Seated Lateral Raise', muscleGroup: 'delts_lateral', muscleLabel: 'כתף צידית', equipment: DB, defaultSets: 3, defaultReps: '12-15', defaultRest: '1 דקה', defaultWeight: '6 ק"ג', defaultWeightKg: 6, cue: 'ישיבה זקופה בלי תנופה, המרפק מוביל' },
  { id: 'lib-upright-row', name: 'חתירה זקופה עם משקולות (DB Upright Row)', englishName: 'Dumbbell Upright Row', muscleGroup: 'delts_lateral', muscleLabel: 'כתף צידית וטרפז', equipment: DB, defaultSets: 3, defaultReps: '10-12', defaultRest: '1-1.5 דקות', defaultWeight: '8 ק"ג', defaultWeightKg: 8, cue: 'מרפקים מובילים עד גובה הכתף, אחיזה רחבה' },
  // push · triceps
  { id: 'lib-kickback', name: 'פשיטות מרפקים בהטיה (DB Kickback)', englishName: 'Dumbbell Kickback', muscleGroup: 'triceps', muscleLabel: 'יד אחורית', equipment: DB, defaultSets: 3, defaultReps: '12-15', defaultRest: '1 דקה', defaultWeight: '6 ק"ג', defaultWeightKg: 6, cue: 'זרוע צמודה לגוף, נעילה מלאה מאחור' },
  // legs · hinge
  { id: 'lib-db-rdl', name: 'דדליפט רומני עם משקולות יד (DB RDL)', englishName: 'Dumbbell Romanian Deadlift', muscleGroup: 'legs_hinge', muscleLabel: 'המסטרינג וישבן', equipment: DB, defaultSets: 3, defaultReps: '8-10', defaultRest: '2 דקות', defaultWeight: '16 ק"ג', defaultWeightKg: 16, cue: 'ציר ירכיים, גב ניטרלי, משקולות צמודות לרגליים' },
  { id: 'lib-sl-bridge', name: 'גשר ישבן ברגל אחת (Single-Leg Glute Bridge)', englishName: 'Single-Leg Glute Bridge', muscleGroup: 'legs_hinge', muscleLabel: 'ישבן והמסטרינג', equipment: BW, defaultSets: 3, defaultReps: '10-12 לכל רגל', defaultRest: '1 דקה', cue: 'דחיפה דרך העקב, נעילת ישבן למעלה' },
  { id: 'lib-nordic', name: 'נורדיק המסטרינג שלילי (Nordic Curl Negative)', englishName: 'Nordic Curl Negative', muscleGroup: 'legs_hinge', muscleLabel: 'המסטרינג', equipment: BW, defaultSets: 3, defaultReps: '4-5', defaultRest: '2 דקות', cue: 'עקבים מקובעים, ירידה איטית בגוף ישר' },
  // legs · calves
  { id: 'lib-standing-calf', name: 'הרמות תאומים בעמידה עם משקולות (Standing Calf Raise)', englishName: 'Standing Calf Raise', muscleGroup: 'legs_calves', muscleLabel: 'תאומים', equipment: DB, defaultSets: 3, defaultReps: '12-15', defaultRest: '1 דקה', defaultWeight: '16 ק"ג', defaultWeightKg: 16, cue: 'טווח מלא על מדרגה, עצירה למעלה' },
  { id: 'lib-seated-calf', name: 'הרמות תאומים בישיבה עם משקולת (Seated Calf Raise)', englishName: 'Seated Calf Raise', muscleGroup: 'legs_calves', muscleLabel: 'תאומים (סולאוס)', equipment: DB, defaultSets: 3, defaultReps: '15-20', defaultRest: '1 דקה', defaultWeight: '12 ק"ג', defaultWeightKg: 12, cue: 'משקולת על הברכיים, עקב יורד עד הסוף' },
  { id: 'lib-pogo', name: 'קפיצות תאומים (Pogo Hops)', englishName: 'Pogo Hops', muscleGroup: 'legs_calves', muscleLabel: 'תאומים וגידים', equipment: BW, defaultSets: 3, defaultReps: '20', defaultRest: '1 דקה', cue: 'קפיצות קצרות ומהירות על כריות כף הרגל' },
  // core · flexion
  { id: 'lib-hanging-knee', name: 'הרמות ברכיים בתלייה (Hanging Knee Raises)', englishName: 'Hanging Knee Raises', muscleGroup: 'core_flexion', muscleLabel: 'בטן תחתונה', equipment: BW, defaultSets: 3, defaultReps: '10-12', defaultRest: '1-1.5 דקות', cue: 'גלגול אגן למעלה, ירידה בשליטה' },
  // core · rotation
  { id: 'lib-russian-twist', name: 'טוויסט רוסי עם משקולת (Russian Twist)', englishName: 'Russian Twist', muscleGroup: 'core_rotation', muscleLabel: 'אלכסונים', equipment: DB, defaultSets: 3, defaultReps: '12', defaultRest: '1.5 דקות', defaultWeight: '2.5 ק"ג', defaultWeightKg: 2.5, cue: 'רגליים באוויר, הסיבוב מגיע מהחזה' },
  { id: 'lib-side-plank', name: 'פלאנק צידי (Side Plank)', englishName: 'Side Plank', muscleGroup: 'core_rotation', muscleLabel: 'אלכסונים', equipment: BW, defaultSets: 3, defaultReps: '30-45 שניות לכל צד', defaultRest: '1 דקה', metric: 'seconds', cue: 'אגן גבוה, גוף בקו ישר' },
  { id: 'lib-oblique-knee', name: 'הרמות ברכיים אלכסוניות בתלייה (Oblique Knee Raises)', englishName: 'Oblique Hanging Knee Raises', muscleGroup: 'core_rotation', muscleLabel: 'אלכסונים ובטן תחתונה', equipment: BW, defaultSets: 3, defaultReps: '8-10 לכל צד', defaultRest: '1-1.5 דקות', cue: 'ברכיים לכיוון המרפק, בלי תנופה' },
  // core · skill & balance
  { id: 'lib-btw-hs', name: 'עמידת ידיים גב לקיר (Back-to-Wall Handstand)', englishName: 'Back-to-Wall Handstand', muscleGroup: 'skill_balance', muscleLabel: 'כתפיים ושיווי משקל', equipment: WALL, defaultSets: 3, defaultReps: '30-45 שניות', defaultRest: '1.5 דקות', metric: 'seconds', cue: 'ידיים נעולות, דחיפה מהכתפיים' },
  { id: 'lib-crow', name: 'עמידת עורב (Crow Pose)', englishName: 'Crow Pose', muscleGroup: 'skill_balance', muscleLabel: 'שיווי משקל וליבה', equipment: BW, defaultSets: 3, defaultReps: '20-30 שניות', defaultRest: '1 דקה', metric: 'seconds', cue: 'ברכיים על הזרועות, משקל קדימה על האצבעות' },
  { id: 'lib-tuck-planche', name: 'החזקת פלאנש מקופל (Tuck Planche Hold)', englishName: 'Tuck Planche Hold', muscleGroup: 'skill_balance', muscleLabel: 'כתפיים וליבה', equipment: BW, defaultSets: 4, defaultReps: '8-12 שניות', defaultRest: '1.5-2 דקות', metric: 'seconds', cue: 'ידיים ישרות, כתפיים מעבר לכפות, גב מעוגל' },
  // ── מקבילונים מעץ (wooden parallettes) ──
  { id: 'lib-pl-deep-pushup', name: 'שכיבות סמיכה עמוקות על מקבילונים (Deep Parallette Push-ups)', englishName: 'Deep Parallette Push-ups', muscleGroup: 'push_horizontal', muscleLabel: 'חזה ויד אחורית', equipment: PARALLETTES, defaultSets: 3, defaultReps: '10-14', defaultRest: '2 דקות', effortTag: 'controlled_volume', cue: 'ירידה עמוקה מתחת לקו הידיים, שכמות פתוחות למעלה, גוף בקו ישר' },
  { id: 'lib-pl-decline-pushup', name: 'שכיבות סמיכה בשיפוע שלילי על מקבילונים (Decline Parallette Push-ups)', englishName: 'Decline Parallette Push-ups', muscleGroup: 'push_horizontal', muscleLabel: 'חזה עליון', equipment: PARALLETTES, defaultSets: 3, defaultReps: '8-12', defaultRest: '2 דקות', effortTag: 'controlled_volume', cue: 'רגליים על הספסל, ידיים על המקבילונים — דגש חזה עליון בטווח תנועה מלא' },
  { id: 'lib-pl-pseudo-planche', name: 'שכיבות סמיכה פסאודו-פלאנש על מקבילונים (Parallette Pseudo Planche Push-ups)', englishName: 'Parallette Pseudo Planche Push-ups', muscleGroup: 'push_horizontal', muscleLabel: 'חזה וכתף קדמית', equipment: PARALLETTES, defaultSets: 3, defaultReps: '8-12', defaultRest: '2 דקות', effortTag: 'peak_strength', cue: 'הישענות כתפיים קדימה מעבר למוטות, אחיזה ניטרלית שומרת על שורש כף היד' },
  { id: 'lib-pl-deficit-hspu', name: 'Wall HSPU עמוק על מקבילונים (Deficit Wall HSPU)', englishName: 'Deficit Wall HSPU', muscleGroup: 'push_vertical', muscleLabel: 'כתפיים ויד אחורית', equipment: PARALLETTES, defaultSets: 4, defaultReps: '1-3', defaultRest: '2.5 דקות', effortTag: 'peak_strength', cue: 'חזה לקיר, הראש יורד מתחת לקו המקבילונים לטווח תנועה מלא, דחיפה חזקה לנעילה' },
  { id: 'lib-pl-deficit-pike', name: 'לחיצת Pike עמוקה על מקבילונים (Deficit Elevated Pike Push-ups)', englishName: 'Deficit Elevated Pike Push-ups', muscleGroup: 'push_vertical', muscleLabel: 'כתפיים', equipment: PARALLETTES, defaultSets: 3, defaultReps: '6-10', defaultRest: '2 דקות', effortTag: 'peak_strength', cue: 'רגליים על הספסל, אגן גבוה, הראש יורד קדימה ומתחת לקו המקבילונים' },
  { id: 'lib-pl-tuck-planche', name: 'החזקת Tuck Planche על מקבילונים (Tuck Planche Hold)', englishName: 'Parallette Tuck Planche Hold', muscleGroup: 'push_vertical', muscleLabel: 'כתפיים וליבה', equipment: PARALLETTES, defaultSets: 3, defaultReps: '10-15 שניות', defaultRest: '2 דקות', effortTag: 'peak_strength', metric: 'seconds', cue: 'זרועות נעולות, דחיפה חזקה דרך השכמות (Protraction), ברכיים צמודות לחזה' },
  { id: 'lib-pl-triceps', name: 'פשיטת מרפקים משקל גוף על מקבילונים (Parallette Triceps Extensions)', englishName: 'Parallette Triceps Extensions', muscleGroup: 'triceps', muscleLabel: 'יד אחורית', equipment: PARALLETTES, defaultSets: 3, defaultReps: '10-12', defaultRest: '1.5 דקות', effortTag: 'controlled_volume', cue: 'מצח יורד מתחת למוטות בכפיפת מרפקים מבוקרת ויישור מלא, גוף מתוח' },
  { id: 'lib-pl-lsit', name: 'החזקת L-Sit על מקבילונים (Parallette L-Sit Hold)', englishName: 'Parallette L-Sit Hold', muscleGroup: 'core_flexion', alsoMatches: ['core_rotation'], muscleLabel: 'ליבה ומכופפי ירך', equipment: PARALLETTES, defaultSets: 3, defaultReps: '15-25 שניות', defaultRest: '1.5 דקות', metric: 'seconds', cue: 'זרועות ישרות, כתפיים דחוסות מטה, רגליים ישרות ומקבילות לרצפה' },
  { id: 'lib-pl-lsit-lifts', name: 'הרמות L-Sit / Tuck-to-L-Sit על מקבילונים (Parallette L-Sit Lifts)', englishName: 'Parallette L-Sit Lifts', muscleGroup: 'core_flexion', alsoMatches: ['core_rotation'], muscleLabel: 'ליבה ומכופפי ירך', equipment: PARALLETTES, defaultSets: 3, defaultReps: '8-10', defaultRest: '1.5 דקות', cue: 'דחיפה חזקה של השכמות מטה והרמת אגן ורגליים בשליטה ללא תנופה' },
]

export const EXERCISE_LIBRARY: readonly LibraryExercise[] = SEED.map(toLibraryExercise)

/** Library entry → plan exercise (sets × reps, rest, load, per-set defaults, effort, cue). */
export function libraryToExercise(item: LibraryExercise): Omit<Exercise, 'id'> {
  const firstReps = Number(item.defaultReps.match(/\d+/)?.[0] ?? NaN)
  const metric: ExerciseMetric = item.metric ?? (/שני|sec/i.test(item.defaultReps) ? 'seconds' : 'reps')
  const kg = item.defaultWeightKg ?? null
  const perSet = Number.isFinite(firstReps)
    ? Array.from({ length: item.defaultSets }, (_, i) => ({ setNumber: i + 1, weightKg: kg, reps: firstReps }))
    : []
  return {
    name: item.name,
    sets: item.defaultSets,
    reps: item.defaultReps,
    ...(item.defaultRest && item.defaultRest !== '—' ? { rest: item.defaultRest } : {}),
    weight: item.defaultWeight || 'משקל גוף',
    metric,
    ...(item.cue ? { notes: item.cue } : {}),
    ...(item.effortTag ? { effortTag: item.effortTag } : {}),
    ...(perSet.length
      ? {
          defaultWeightKg: kg,
          defaultReps: firstReps,
          defaultSets: perSet,
          // No defaultsUpdatedAt: library values are seed values, so the user's
          // own saved defaults / last logged sets for this exercise win.
        }
      : {}),
  }
}

function norm(text: string): string {
  return text
    .normalize('NFKC')
    .toLocaleLowerCase('he')
    .replace(/["'״׳()\-–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Library entry that is this plan exercise: exact name, else the longest
 * library name contained in it (e.g. "כפיפות פטיש / Zottman Curls עם משקולות
 * יד" → "כפיפות פטיש / Zottman Curls"). Short fragments never match.
 */
export function findLibraryMatch(name: string, items: readonly LibraryExercise[]): LibraryExercise | null {
  const n = norm(name)
  if (!n) return null
  const exact = items.find((i) => norm(i.name) === n)
  if (exact) return exact
  let best: LibraryExercise | null = null
  let bestLen = 0
  for (const i of items) {
    const k = norm(i.name)
    if (k.length >= 6 && n.includes(k) && k.length > bestLen) {
      best = i
      bestLen = k.length
    }
  }
  return best
}

/**
 * Muscle group of a plan exercise (Block 3, skill stages, custom names): its
 * library entry, else inferred from its Stickman figure.
 */
export function inferMuscleGroup(name: string, items: readonly LibraryExercise[]): MuscleGroup | null {
  const match = findLibraryMatch(name, items)
  if (match) return match.muscleGroup
  return FIGURE_GROUP[exerciseFigureKind(name)] ?? null
}

const FIGURE_GROUP: Partial<Record<ExerciseFigureKind, MuscleGroup>> = {
  weightedPull: 'pull_vertical',
  weightedChin: 'pull_vertical',
  archerPull: 'pull_vertical',
  oneArmChin: 'pull_vertical',
  explosivePull: 'pull_vertical',
  muscleUp: 'pull_vertical',
  pullUp: 'pull_vertical',
  frontLeverRow: 'pull_horizontal',
  invertedRow: 'pull_horizontal',
  dumbbellRow: 'pull_horizontal',
  rearDeltFly: 'pull_horizontal',
  row: 'pull_horizontal',
  hammerCurl: 'biceps',
  inclineCurl: 'biceps',
  oneArmHang: 'pull_grip_hang',
  deadHang: 'pull_grip_hang',
  farmerHold: 'pull_grip_hang',
  straightBarDips: 'push_horizontal',
  weightedDips: 'push_horizontal',
  dips: 'push_horizontal',
  pseudoPlanche: 'push_horizontal',
  declinePush: 'push_horizontal',
  pushUp: 'push_horizontal',
  benchPress: 'push_horizontal',
  inclinePress: 'push_horizontal',
  hspu: 'push_vertical',
  hspuFull: 'push_vertical',
  pikePush: 'push_vertical',
  shoulderPress: 'push_vertical',
  lateralRaise: 'delts_lateral',
  skullCrusher: 'triceps',
  overheadExtension: 'triceps',
  tricepsPushdown: 'triceps',
  kickback: 'triceps',
  bulgarian: 'legs_quad',
  pistol: 'legs_quad',
  gobletSquat: 'legs_quad',
  wallSit: 'legs_quad',
  jumpSquat: 'legs_quad',
  squat: 'legs_quad',
  singleLegRdl: 'legs_hinge',
  gluteBridge: 'legs_hinge',
  nordic: 'legs_hinge',
  bStanceRdl: 'legs_hinge',
  calfRaise: 'legs_calves',
  singleLegCalfRaise: 'legs_calves',
  toesToBar: 'core_flexion',
  kneeRaise: 'core_flexion',
  core: 'core_flexion',
  plank: 'core_flexion',
  windshieldWipers: 'core_rotation',
  sidePlank: 'core_rotation',
  russianTwist: 'core_rotation',
  handstand: 'skill_balance',
  handstandLegLift: 'skill_balance',
  heelPulls: 'skill_balance',
  kickUp: 'skill_balance',
  frogStretch: 'skill_balance',
  pancake: 'skill_balance',
  singleLegStand: 'skill_balance',
  lSit: 'skill_balance',
  crow: 'skill_balance',
  tuckPlanche: 'skill_balance',
  'parallette-pushup': 'push_horizontal',
  'parallette-hspu': 'push_vertical',
  'parallette-pike': 'push_vertical',
  'parallette-planche': 'push_vertical',
  'parallette-triceps': 'triceps',
  'parallette-lsit': 'core_flexion',
}

/** Order inside "מתאימים להחלפה": the user's own exercises, then the parallettes, then the rest. */
function matchRank(i: LibraryExercise): number {
  return i.custom ? 0 : i.equipment === PARALLETTES ? 1 : 2
}

/**
 * Swap candidates for `oldName`, in three strict tiers (the exercise itself
 * excluded): same workoutType AND muscleGroup (or a group the entry also
 * matches) → same workoutType, other muscles → everything else.
 */
export function swapTiers(
  oldName: string,
  items: readonly LibraryExercise[],
): { group: MuscleGroup | null; matches: LibraryExercise[]; sameType: LibraryExercise[]; rest: LibraryExercise[] } {
  const group = inferMuscleGroup(oldName, items)
  const self = findLibraryMatch(oldName, items)
  const oldKey = norm(oldName)
  const candidates = items.filter((i) => i.id !== self?.id && norm(i.name) !== oldKey)
  if (!group) return { group: null, matches: [], sameType: [], rest: candidates }
  const type = MUSCLE_GROUP_META[group].workoutType
  const fits = (i: LibraryExercise) => i.muscleGroup === group || Boolean(i.alsoMatches?.includes(group))
  return {
    group,
    matches: candidates.filter((i) => i.workoutType === type && fits(i)).sort((a, b) => matchRank(a) - matchRank(b)),
    sameType: candidates.filter((i) => i.workoutType === type && !fits(i)),
    rest: candidates.filter((i) => i.workoutType !== type),
  }
}

/** Free-text search over Hebrew / English name, muscle, group and equipment. */
export function matchesLibrarySearch(item: LibraryExercise, query: string): boolean {
  const q = norm(query)
  if (!q) return true
  const hay = norm(`${item.name} ${item.englishName ?? ''} ${item.muscleLabel} ${item.groupLabel} ${item.equipment} ${EQUIPMENT_KEYWORDS[item.equipment] ?? ''} ${MUSCLE_GROUP_META[item.muscleGroup].label}`)
  return q.split(' ').every((part) => hay.includes(part))
}
