/**
 * Exercise Library ("מאגר תרגילים"): curated home calisthenics & streetlifting
 * catalog (Power Tower / pull-up + dip station, weight belt, dumbbells,
 * floor / wall only — no gym machines) plus the user's own custom exercises
 * (lib/exerciseLibraryStore, synced inside `consistency_day_marks`).
 *
 * Every entry carries a guaranteed Stickman figure (`svgKey`) and its
 * antagonist-posing cue (one of the four, or null) derived from the name, so
 * a swapped-in exercise renders exactly like a plan exercise.
 */
import { exerciseFigureKind, type ExerciseFigureKind } from '../components/ExerciseStickmanSvg'
import { recommendAntagonist } from '../lib/antagonistPosing'
import type { EffortTag, Exercise, ExerciseMetric } from '../lib/types'

export type LibraryCategory =
  | 'pull_vertical'
  | 'pull_horizontal'
  | 'push_vertical'
  | 'push_horizontal'
  | 'legs'
  | 'biceps'
  | 'triceps'
  | 'core'
  | 'skill_hold'

export type LibraryGroup = 'משיכה' | 'דחיפה' | 'כתפיים' | 'רגליים' | 'ידיים' | 'ליבה' | 'מיומנות'

export type LibraryEquipment = 'משקל גוף' | 'חגורת משקל' | 'משקולות יד' | 'קיר / משקל גוף'

export const LIBRARY_EQUIPMENT: readonly LibraryEquipment[] = ['משקל גוף', 'חגורת משקל', 'משקולות יד', 'קיר / משקל גוף']

export type LibraryExercise = {
  id: string
  /** Clear Hebrew name (the name written into the plan). */
  name: string
  /** Short English subtitle. */
  englishName?: string
  category: LibraryCategory
  groupLabel: LibraryGroup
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
  /** One of the four antagonist cues; null for legs / core / hangs / lateral raises. */
  antagonistCue: string | null
  /** True for the user's own exercises. */
  custom?: boolean
}

export const CATEGORY_GROUP: Readonly<Record<LibraryCategory, LibraryGroup>> = {
  pull_vertical: 'משיכה',
  pull_horizontal: 'משיכה',
  push_horizontal: 'דחיפה',
  push_vertical: 'כתפיים',
  legs: 'רגליים',
  biceps: 'ידיים',
  triceps: 'ידיים',
  core: 'ליבה',
  skill_hold: 'מיומנות',
}

export const CATEGORY_LABELS: Readonly<Record<LibraryCategory, string>> = {
  pull_vertical: 'משיכה אנכית',
  pull_horizontal: 'משיכה אופקית · גב אמצעי',
  push_horizontal: 'דחיפה אופקית · חזה',
  push_vertical: 'דחיפה אנכית · כתפיים',
  legs: 'רגליים',
  biceps: 'יד קדמית',
  triceps: 'יד אחורית',
  core: 'ליבה',
  skill_hold: 'מיומנות והחזקות',
}

/** Default target muscle per category (used by the custom-exercise form). */
export const CATEGORY_MUSCLE: Readonly<Record<LibraryCategory, string>> = {
  pull_vertical: 'גב רחב ויד קדמית',
  pull_horizontal: 'גב אמצעי',
  push_horizontal: 'חזה ויד אחורית',
  push_vertical: 'כתפיים',
  legs: 'ארבע-ראשי וישבן',
  biceps: 'יד קדמית ואמות',
  triceps: 'יד אחורית',
  core: 'ליבה ואלכסונים',
  skill_hold: 'ליבה ואלכסונים',
}

/** Category order in the library list. */
export const LIBRARY_CATEGORIES: readonly LibraryCategory[] = [
  'pull_vertical',
  'pull_horizontal',
  'push_horizontal',
  'push_vertical',
  'legs',
  'biceps',
  'triceps',
  'core',
  'skill_hold',
]

type Seed = Omit<LibraryExercise, 'groupLabel' | 'svgKey' | 'antagonistCue' | 'id'> & { id: string }

/** Resolve the derived fields (group, figure, posing) of a raw entry. */
export function toLibraryExercise(seed: Omit<LibraryExercise, 'groupLabel' | 'svgKey' | 'antagonistCue'>): LibraryExercise {
  const lookup = `${seed.name} ${seed.englishName ?? ''}`
  const byName = exerciseFigureKind(seed.name)
  return {
    ...seed,
    groupLabel: CATEGORY_GROUP[seed.category],
    svgKey: byName !== 'generic' ? byName : exerciseFigureKind(lookup),
    antagonistCue: recommendAntagonist(lookup)?.cue ?? null,
  }
}

const BW: LibraryEquipment = 'משקל גוף'
const BELT: LibraryEquipment = 'חגורת משקל'
const DB: LibraryEquipment = 'משקולות יד'
const WALL: LibraryEquipment = 'קיר / משקל גוף'

const SEED: readonly Seed[] = [
  // ── משיכה אנכית ──────────────────────────────────────────────
  { id: 'lib-pullups', name: 'מתח בנים', englishName: 'Weighted Pull-ups', category: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BELT, defaultSets: 3, defaultReps: '5-6', defaultRest: '2-3 דקות', defaultWeight: '15 ק"ג', defaultWeightKg: 15, effortTag: 'controlled_volume', cue: 'שליטה מלאה ועצירה קצרה למעלה' },
  { id: 'lib-weighted-chin', name: 'מתח בנות עם משקל', englishName: 'Weighted Chin-ups', category: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BELT, defaultSets: 3, defaultReps: '4-6', defaultRest: '2-3 דקות', defaultWeight: '20 ק"ג', defaultWeightKg: 20, effortTag: 'peak_strength', cue: 'אחיזה תחתית (כפות ידיים אליך), סנטר מעל המוט בשליטה מלאה' },
  { id: 'lib-wide-pull', name: 'מתח באחיזה רחבה', englishName: 'Wide-Grip Pull-ups', category: 'pull_vertical', muscleLabel: 'גב רחב', equipment: BW, defaultSets: 3, defaultReps: '6-8', defaultRest: '2 דקות', cue: 'מרפקים למטה ולצדדים, חזה אל המוט' },
  { id: 'lib-ctb', name: 'מתח חזה מתפרץ (Chest To Bar)', englishName: 'Chest-to-Bar Pull-ups', category: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BW, defaultSets: 3, defaultReps: '4-6', defaultRest: '2 דקות', effortTag: 'explosive', cue: 'משיכה מתפרצת עד שהחזה נוגע במוט' },
  { id: 'lib-high-pull', name: 'מתח מתפרץ גבוה (High Pull-ups)', englishName: 'High Pull-ups', category: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BW, defaultSets: 3, defaultReps: '4', defaultRest: '2-3 דקות', effortTag: 'explosive', cue: 'משיכה מתפרצת לגובה בטן עליונה, ירידה בשליטה' },
  { id: 'lib-muscle-up', name: 'מתח עליית כוח (Muscle-Up / Negative MU)', englishName: 'Muscle-Up', category: 'pull_vertical', muscleLabel: 'גב רחב ויד אחורית', equipment: BW, defaultSets: 3, defaultReps: '3', defaultRest: '3 דקות', effortTag: 'explosive', cue: 'משיכה מתפרצת לבטן תחתונה, מעבר מהיר של פרקי הידיים' },
  { id: 'lib-archer-pull', name: 'מתח קשת (Archer Pull-ups)', englishName: 'Archer Pull-ups', category: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BW, defaultSets: 3, defaultReps: '4-6 לכל צד', defaultRest: '2-3 דקות', effortTag: 'peak_strength', cue: 'היד העובדת מושכת, היד השנייה ישרה ורק מייצבת' },
  { id: 'lib-commando', name: 'מתח קומנדו (Commando Pull-ups)', englishName: 'Commando Pull-ups', category: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BW, defaultSets: 3, defaultReps: '4-6 לכל צד', defaultRest: '2 דקות', cue: 'אחיזה צמודה לאורך המוט, הראש עובר לסירוגין מכל צד' },
  { id: 'lib-oac-ecc', name: 'ירידה איטית ביד אחת (OAC Eccentrics)', englishName: 'One-Arm Chin-Up Eccentrics', category: 'pull_vertical', muscleLabel: 'גב רחב ויד קדמית', equipment: BW, defaultSets: 3, defaultReps: "3 לכל צד (5 שנ' ירידה)", defaultRest: '3 דקות', effortTag: 'peak_strength', cue: 'עלייה בשתי ידיים, ירידה של 5 שניות ביד אחת' },
  { id: 'lib-sbd', name: 'מקבילים על מוט ישר (Straight Bar Dips)', englishName: 'Straight Bar Dips', category: 'pull_vertical', muscleLabel: 'חזה ויד אחורית', equipment: BW, defaultSets: 3, defaultReps: '6-8', defaultRest: '2 דקות', cue: 'מעבר עליית הכוח: כתפיים מעל המוט, ירידה עד הבטן העליונה' },

  // ── משיכה אופקית / גב אמצעי ───────────────────────────────────
  { id: 'lib-db-row', name: 'חתירה ביד אחת עם משקולת יד (Single-Arm Dumbbell Row)', englishName: 'Single-Arm Dumbbell Row', category: 'pull_horizontal', muscleLabel: 'גב אמצעי', equipment: DB, defaultSets: 3, defaultReps: '8-10 לכל יד', defaultRest: '1.5-2 דקות', defaultWeight: '16 ק"ג', defaultWeightKg: 16, effortTag: 'controlled_volume', cue: 'משיכה צמודה למותן, עצירה קצרה בשיא הכיווץ' },
  { id: 'lib-bent-row', name: 'חתירה כפולה בהטיה עם משקולות (Bent-Over DB Row)', englishName: 'Bent-Over DB Row', category: 'pull_horizontal', muscleLabel: 'גב אמצעי', equipment: DB, defaultSets: 3, defaultReps: '8-10', defaultRest: '1.5-2 דקות', defaultWeight: '14 ק"ג', defaultWeightKg: 14, cue: 'גב ישר, מרפקים לאחור לאורך הגוף' },
  { id: 'lib-inverted-row', name: 'חתירה הפוכה על מקבילים (Inverted Row)', englishName: 'Inverted Row', category: 'pull_horizontal', muscleLabel: 'גב אמצעי', equipment: BW, defaultSets: 3, defaultReps: '10-12', defaultRest: '1.5 דקות', cue: 'גוף ישר כקרש, חזה אל המוט' },
  { id: 'lib-rear-delt', name: 'הרחקות כתף אחורית בהטיה (Rear Delt Fly)', englishName: 'Rear Delt Fly', category: 'pull_horizontal', muscleLabel: 'כתף אחורית', equipment: DB, defaultSets: 3, defaultReps: '12-15', defaultRest: '1 דקה', defaultWeight: '4-6 ק"ג', defaultWeightKg: 5, cue: 'מרפקים רכים, משיכה לצדדים בלי תנופה' },

  // ── דחיפה אופקית / חזה ───────────────────────────────────────
  { id: 'lib-heavy-dips', name: 'מקבילים כבד (פירמידה הפוכה)', englishName: 'Heavy Weighted Dips', category: 'push_horizontal', muscleLabel: 'חזה ויד אחורית', equipment: BELT, defaultSets: 3, defaultReps: '2 / 4 / 6', defaultRest: '3-4 דקות', defaultWeight: '25 / 20 / 15 ק"ג', defaultWeightKg: 25, effortTag: 'peak_strength', cue: 'כתפיים מטה, טווח מלא' },
  { id: 'lib-weighted-dips', name: 'מקבילים עם משקל (טווח מלא)', englishName: 'Weighted Dips', category: 'push_horizontal', muscleLabel: 'חזה ויד אחורית', equipment: BELT, defaultSets: 3, defaultReps: '6-8', defaultRest: '2-3 דקות', defaultWeight: '10 ק"ג', defaultWeightKg: 10, effortTag: 'controlled_volume', cue: 'ירידה עד 90° במרפק ומטה, נעילה מלאה למעלה' },
  { id: 'lib-pseudo', name: 'שכיבות סמיכה פסאודו-פלאנש (Pseudo Planche Push-ups)', englishName: 'Pseudo Planche Push-ups', category: 'push_horizontal', muscleLabel: 'חזה וכתף קדמית', equipment: BW, defaultSets: 2, defaultReps: '6-8', defaultRest: '2 דקות', effortTag: 'peak_strength', cue: 'הישענות מקסימלית קדימה, ידיים מול המותן' },
  { id: 'lib-explosive-decline', name: 'שכיבות סמיכה מתפרצות בשיפוע שלילי', englishName: 'Explosive Decline Push-ups', category: 'push_horizontal', muscleLabel: 'חזה עליון ויד אחורית', equipment: BW, defaultSets: 2, defaultReps: '6-8', defaultRest: '2 דקות', effortTag: 'explosive', cue: 'ניתוק מלא של הידיים מהרצפה' },
  { id: 'lib-diamond', name: 'שכיבות סמיכה יהלום (Diamond Push-ups)', englishName: 'Diamond Push-ups', category: 'push_horizontal', muscleLabel: 'יד אחורית וחזה', equipment: BW, defaultSets: 3, defaultReps: '10-15', defaultRest: '1.5 דקות', cue: 'ידיים צמודות ביהלום, מרפקים צמודים לגוף' },
  { id: 'lib-archer-push', name: 'שכיבות סמיכה קשת (Archer Push-ups)', englishName: 'Archer Push-ups', category: 'push_horizontal', muscleLabel: 'חזה ויד אחורית', equipment: BW, defaultSets: 3, defaultReps: '5-8 לכל צד', defaultRest: '2 דקות', cue: 'היד העובדת כפופה, השנייה ישרה לצד' },
  { id: 'lib-weighted-pushup', name: 'שכיבות סמיכה עם משקל / שיפוע שלילי', englishName: 'Weighted / Decline Push-ups', category: 'push_horizontal', muscleLabel: 'חזה ויד אחורית', equipment: BELT, defaultSets: 3, defaultReps: '8-12', defaultRest: '1.5-2 דקות', cue: 'גוף ישר, חזה עד הרצפה' },

  // ── דחיפה אנכית / כתפיים ─────────────────────────────────────
  { id: 'lib-db-press', name: 'לחיצת כתפיים עם משקולות יד', englishName: 'Dumbbell Shoulder Press', category: 'push_vertical', muscleLabel: 'כתפיים', equipment: DB, defaultSets: 3, defaultReps: '8-10', defaultRest: '2 דקות', defaultWeight: '14 ק"ג', defaultWeightKg: 14, cue: 'ליבה נעולה, לחיצה ישרה מעל הראש' },
  { id: 'lib-wall-hspu-neg', name: 'Wall HSPU שלילי איטי', englishName: 'Negative Wall HSPU', category: 'push_vertical', muscleLabel: 'כתפיים ויד אחורית', equipment: WALL, defaultSets: 3, defaultReps: '5', defaultRest: '2-3 דקות', effortTag: 'peak_strength', cue: 'ירידה של 5 שניות עד הראש' },
  { id: 'lib-ctw-hspu', name: 'Full Chest-to-Wall HSPU', englishName: 'Chest-to-Wall HSPU', category: 'push_vertical', muscleLabel: 'כתפיים ויד אחורית', equipment: WALL, defaultSets: 3, defaultReps: '3-5', defaultRest: '3 דקות', effortTag: 'peak_strength', cue: 'גוף ישר מול הקיר, טווח מלא' },
  { id: 'lib-elevated-pike', name: 'לחיצת כתפיים Pike ברגליים מוגבהות (Elevated Pike Push-ups)', englishName: 'Elevated Pike Push-ups', category: 'push_vertical', muscleLabel: 'כתפיים', equipment: BW, defaultSets: 3, defaultReps: '5-8', defaultRest: '2 דקות', effortTag: 'peak_strength', cue: 'אגן גבוה, ראש עובר אל מעבר לקו הידיים' },
  { id: 'lib-arnold', name: 'לחיצת ארנולד עם משקולות יד (Arnold Press)', englishName: 'Arnold Press', category: 'push_vertical', muscleLabel: 'כתפיים', equipment: DB, defaultSets: 3, defaultReps: '8-10', defaultRest: '1.5-2 דקות', defaultWeight: '12 ק"ג', defaultWeightKg: 12, cue: 'סיבוב כפות הידיים בזמן הלחיצה' },
  { id: 'lib-lateral', name: 'הרחקות לצדדים (Lateral Raises)', englishName: 'Lateral Raises', category: 'push_vertical', muscleLabel: 'כתף צידית', equipment: DB, defaultSets: 3, defaultReps: '10-12', defaultRest: '1 דקה', defaultWeight: '6-8 ק"ג', defaultWeightKg: 6, cue: 'מרפק מוביל, עצירה בגובה הכתף' },

  // ── רגליים ──────────────────────────────────────────────────
  { id: 'lib-bulgarian', name: 'סקוואט בולגרי עם משקולות יד', englishName: 'Bulgarian Split Squat', category: 'legs', muscleLabel: 'ארבע-ראשי וישבן', equipment: DB, defaultSets: 3, defaultReps: '6-8 לכל רגל', defaultRest: '2 דקות', defaultWeight: '8-10 ק"ג בכל יד', defaultWeightKg: 8, effortTag: 'peak_strength', cue: 'ברך קדמית מעל כף הרגל, ירידה עמוקה' },
  { id: 'lib-sl-rdl', name: 'דדליפט רומני ברגל אחת (Single-Leg RDL)', englishName: 'Single-Leg RDL', category: 'legs', muscleLabel: 'המסטרינג וישבן', equipment: DB, defaultSets: 3, defaultReps: '8 לכל רגל', defaultRest: '1.5-2 דקות', defaultWeight: '12 ק"ג', defaultWeightKg: 12, cue: 'גב ישר, אגן נשאר ישר לרצפה' },
  { id: 'lib-reverse-lunge', name: 'לאנג׳ים אחוריים עם משקולות', englishName: 'Reverse Lunges', category: 'legs', muscleLabel: 'ארבע-ראשי וישבן', equipment: DB, defaultSets: 3, defaultReps: '8-10 לכל רגל', defaultRest: '1.5-2 דקות', defaultWeight: '10 ק"ג בכל יד', defaultWeightKg: 10, cue: 'צעד אחורה, ברך אחורית כמעט נוגעת ברצפה' },
  { id: 'lib-goblet', name: 'גובלט סקוואט (Goblet Squat)', englishName: 'Goblet Squat', category: 'legs', muscleLabel: 'ארבע-ראשי וישבן', equipment: DB, defaultSets: 3, defaultReps: '10-12', defaultRest: '1.5-2 דקות', defaultWeight: '20 ק"ג', defaultWeightKg: 20, cue: 'משקולת צמודה לחזה, חזה גבוה' },
  { id: 'lib-pistol', name: 'פיסטול סקוואט (Pistol Squat / Assisted)', englishName: 'Pistol Squat', category: 'legs', muscleLabel: 'ארבע-ראשי וישבן', equipment: BW, defaultSets: 3, defaultReps: '5 לכל רגל', defaultRest: '2 דקות', cue: 'רגל חופשית ישרה קדימה, ירידה בשליטה' },
  { id: 'lib-calf', name: 'הרמות תאומים ברגל אחת', englishName: 'Single-Leg Calf Raises', category: 'legs', muscleLabel: 'תאומים', equipment: DB, defaultSets: 3, defaultReps: '12-15 לכל רגל', defaultRest: '1 דקה', cue: 'עלייה מלאה על הבהונות, ירידה איטית' },
  { id: 'lib-sl-wallsit', name: 'וול-סיט ברגל אחת', englishName: 'Single-Leg Wall Sit', category: 'legs', muscleLabel: 'ארבע-ראשי', equipment: WALL, defaultSets: 3, defaultReps: '30 שניות לכל רגל', defaultRest: '1 דקה', metric: 'seconds', cue: 'ירך מקבילה לרצפה, גב צמוד לקיר' },

  // ── ידיים ───────────────────────────────────────────────────
  { id: 'lib-hammer', name: 'כפיפות פטיש / Zottman Curls', englishName: 'Hammer / Zottman Curls', category: 'biceps', muscleLabel: 'יד קדמית ואמות', equipment: DB, defaultSets: 3, defaultReps: '8-10', defaultRest: '1-2 דקות', defaultWeight: '12 ק"ג', defaultWeightKg: 12, cue: 'עלייה באחיזת פטיש, ירידה איטית באחיזה הפוכה' },
  { id: 'lib-incline-curl', name: 'כפיפת מרפקים בשיפוע + החזקה ב-90°', englishName: 'Incline Curl + 90° Hold', category: 'biceps', muscleLabel: 'יד קדמית', equipment: DB, defaultSets: 3, defaultReps: '8-10', defaultRest: '1-2 דקות', defaultWeight: '10 ק"ג', defaultWeightKg: 10, cue: 'מרפק מאחורי הגוף, עצירה של 2 שניות ב-90°' },
  { id: 'lib-standing-curl', name: 'כפיפת מרפקים בעמידה עם משקולות', englishName: 'Standing Dumbbell Curl', category: 'biceps', muscleLabel: 'יד קדמית', equipment: DB, defaultSets: 3, defaultReps: '10-12', defaultRest: '1 דקה', defaultWeight: '10 ק"ג', defaultWeightKg: 10, cue: 'מרפקים צמודים, בלי תנופה' },
  { id: 'lib-skull', name: 'Skull Crushers עם משקולות', englishName: 'Dumbbell Skull Crushers', category: 'triceps', muscleLabel: 'יד אחורית', equipment: DB, defaultSets: 3, defaultReps: '10-12', defaultRest: '1-2 דקות', defaultWeight: '8 ק"ג', defaultWeightKg: 8, cue: 'מרפקים מכוונים לתקרה, ירידה אל המצח' },
  { id: 'lib-oh-ext', name: 'פשיטת מרפקים מעל הראש עם משקולת', englishName: 'Overhead Triceps Extension', category: 'triceps', muscleLabel: 'יד אחורית', equipment: DB, defaultSets: 3, defaultReps: '10-12', defaultRest: '1 דקה', defaultWeight: '14 ק"ג', defaultWeightKg: 14, cue: 'מרפקים צמודים לראש, מתיחה מלאה למטה' },
  { id: 'lib-narrow-dips', name: 'מקבילים צרים ליד אחורית', englishName: 'Narrow Triceps Dips', category: 'triceps', muscleLabel: 'יד אחורית', equipment: BW, defaultSets: 3, defaultReps: '10-12', defaultRest: '1.5 דקות', cue: 'גוף זקוף, מרפקים צמודים לאחור' },

  // ── ליבה ומיומנות ───────────────────────────────────────────
  { id: 'lib-wipers', name: 'וישרים על המוט (Hanging Windshield Wipers)', englishName: 'Hanging Windshield Wipers', category: 'core', muscleLabel: 'ליבה ואלכסונים', equipment: BW, defaultSets: 3, defaultReps: '6-8', defaultRest: '1-2 דקות', cue: 'רגליים ישרות או ברכיים כפופות בשליטה' },
  { id: 'lib-ttb', name: 'הרמת רגליים ישרות למוט (Toes To Bar)', englishName: 'Toes To Bar', category: 'core', muscleLabel: 'ליבה ומכופפי ירך', equipment: BW, defaultSets: 3, defaultReps: '8-10', defaultRest: '1-2 דקות', cue: 'בלי תנופה, רגליים ישרות עד המוט' },
  { id: 'lib-oa-hang', name: 'תלייה אקטיבית בשכמות ביד אחת', englishName: 'One-Arm Active Hang', category: 'skill_hold', muscleLabel: 'גב רחב ואחיזה', equipment: BW, defaultSets: 3, defaultReps: '15-20 שניות לכל יד', defaultRest: '1-2 דקות', metric: 'seconds', cue: 'שכמה אסופה למטה, Core מוחזק' },
  { id: 'lib-hollow', name: 'החזקת הולו (Hollow Body Hold)', englishName: 'Hollow Body Hold', category: 'core', muscleLabel: 'ליבה', equipment: BW, defaultSets: 3, defaultReps: '30 שניות', defaultRest: '1 דקה', metric: 'seconds', cue: 'גב תחתון צמוד לרצפה' },
  { id: 'lib-lsit', name: 'החזקת L-Sit על מקבילים', englishName: 'L-Sit Hold', category: 'skill_hold', muscleLabel: 'ליבה ומכופפי ירך', equipment: BW, defaultSets: 3, defaultReps: '15-20 שניות', defaultRest: '90 שניות', metric: 'seconds', cue: 'כתפיים דוחפות מטה, רגליים ישרות' },
  { id: 'lib-ctw-hs', name: 'עמידת ידיים חזה לקיר', englishName: 'Chest-to-Wall Handstand', category: 'skill_hold', muscleLabel: 'כתפיים וליבה', equipment: WALL, defaultSets: 1, defaultReps: '60 שניות', defaultRest: '—', metric: 'seconds', cue: 'חזה לקיר, גוף ישר, ידיים נעולות' },
  { id: 'lib-rkc', name: 'פלאנק משוקלל / RKC Plank', englishName: 'Weighted / RKC Plank', category: 'core', muscleLabel: 'ליבה', equipment: BELT, defaultSets: 3, defaultReps: '30 שניות', defaultRest: '1 דקה', metric: 'seconds', cue: 'ישבן וליבה מכווצים במקסימום' },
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
          defaultsUpdatedAt: new Date().toISOString(),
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

/** Library entry that best matches a plan exercise name (exact, then substring either way). */
export function findLibraryMatch(name: string, items: readonly LibraryExercise[]): LibraryExercise | null {
  const n = norm(name)
  if (!n) return null
  const exact = items.find((i) => norm(i.name) === n)
  if (exact) return exact
  return (
    items.find((i) => {
      const k = norm(i.name)
      return k.length >= 6 && (n.includes(k) || k.includes(n))
    }) ?? null
  )
}

/** Category of a plan exercise: its library match, else inferred from its figure. */
export function inferCategory(name: string, items: readonly LibraryExercise[]): LibraryCategory | null {
  const match = findLibraryMatch(name, items)
  if (match) return match.category
  const kind = exerciseFigureKind(name)
  const FROM_FIGURE: Partial<Record<ExerciseFigureKind, LibraryCategory>> = {
    weightedPull: 'pull_vertical',
    weightedChin: 'pull_vertical',
    archerPull: 'pull_vertical',
    oneArmChin: 'pull_vertical',
    explosivePull: 'pull_vertical',
    muscleUp: 'pull_vertical',
    pullUp: 'pull_vertical',
    straightBarDips: 'pull_vertical',
    frontLeverRow: 'pull_horizontal',
    invertedRow: 'pull_horizontal',
    dumbbellRow: 'pull_horizontal',
    rearDeltFly: 'pull_horizontal',
    row: 'pull_horizontal',
    weightedDips: 'push_horizontal',
    dips: 'push_horizontal',
    pseudoPlanche: 'push_horizontal',
    declinePush: 'push_horizontal',
    pushUp: 'push_horizontal',
    benchPress: 'push_horizontal',
    hspu: 'push_vertical',
    pikePush: 'push_vertical',
    shoulderPress: 'push_vertical',
    lateralRaise: 'push_vertical',
    bulgarian: 'legs',
    singleLegRdl: 'legs',
    pistol: 'legs',
    gobletSquat: 'legs',
    wallSit: 'legs',
    calfRaise: 'legs',
    squat: 'legs',
    hammerCurl: 'biceps',
    inclineCurl: 'biceps',
    skullCrusher: 'triceps',
    overheadExtension: 'triceps',
    tricepsPushdown: 'triceps',
    toesToBar: 'core',
    windshieldWipers: 'core',
    core: 'core',
    plank: 'core',
    oneArmHang: 'skill_hold',
    handstand: 'skill_hold',
    lSit: 'skill_hold',
  }
  return FROM_FIGURE[kind] ?? null
}

/** Free-text search over Hebrew / English name, muscle, group and equipment. */
export function matchesLibrarySearch(item: LibraryExercise, query: string): boolean {
  const q = norm(query)
  if (!q) return true
  const hay = norm(`${item.name} ${item.englishName ?? ''} ${item.muscleLabel} ${item.groupLabel} ${item.equipment} ${CATEGORY_LABELS[item.category]}`)
  return q.split(' ').every((part) => hay.includes(part))
}
