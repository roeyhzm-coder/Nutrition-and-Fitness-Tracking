import type {
  DaySession,
  Exercise,
  WorkoutDay,
  WorkoutProgram,
  WorkoutTemplate,
} from '../lib/types'
import { uid, WEEKDAYS } from '../lib/types'
import { currentWorkoutName } from '../lib/workoutNames'
import { isRenamedExerciseName, resolveExerciseAlias } from '../lib/exerciseAliases'
import { EXERCISE_MEDIA } from './exerciseMedia.generated'

type SeedExercise = Omit<Exercise, 'id'>

const BW = 'משקל גוף'
const SEED_UPDATED_AT = '2026-09-25T00:00:00.000Z'

function template(
  id: string,
  name: string,
  exercises: SeedExercise[],
): WorkoutTemplate {
  return {
    id,
    name,
    updatedAt: SEED_UPDATED_AT,
    exercises: exercises.map((ex, i) => {
      const exId = `${id}-${i + 1}`
      const media = EXERCISE_MEDIA[exId]
      return media
        ? { id: exId, ...ex, imageUrl: media.imageUrl, mediaUrl: media.videoUrl }
        : { id: exId, ...ex }
    }),
  }
}

/**
 * Stamp of the Block 3 prescription (rev 1 = 2026-11-25 rebuild). Saved
 * defaults older than this never override the official Block 3 numbers.
 */
export const B3_UPDATED_AT = '2026-11-25T00:00:00.000Z'
/**
 * Rev 2 (2026-11-28): new Pull 3 lineup, Combined 3 without the duplicate
 * weighted chin-up, Push 3 explosive / RDL cues. Exercises whose numbers
 * changed carry this stamp, so older saved defaults are re-stamped once.
 */
export const B3_REV2_AT = '2026-11-28T00:00:00.000Z'
/**
 * Rev 3 (2026-12-04): 4+1 week (Wed rest), Pull skill slot first + controlled
 * secondary volume, intensity tags. Exercises whose numbers changed carry this stamp.
 */
export const B3_REV3_AT = '2026-12-04T00:00:00.000Z'
/**
 * Rev 4 (2026-12-06): Pull 3 slot #3 L-Sit Pull-ups → Single-Arm Dumbbell Row;
 * neutral/wide controlled volume straight sets 3 × 15 ק"ג × 6.
 */
export const B3_REV4_AT = '2026-12-06T00:00:00.000Z'

/**
 * Rev 5 (2026-12-10): the plan's pull-up was renamed to "מתח בנים" in place —
 * same id, order, sets and saved weights.
 */
/**
 * Rev 6 (2026-12-13): Pull Skill Slot default "מתח קשת (Archer Pull-ups)" →
 * "מתח בנות עם משקל" (weighted chin-ups), swapped in place. No other
 * exercise, saved weight or custom order is touched.
 */
export const B3_REV6_AT = '2026-12-13T00:00:00.000Z'
/**
 * Rev 7 (2026-12-16): weeks 6-12 prescription. A sequence of five workouts
 * (Pull A, Push A, Pull B, Push B, Combined) replaces the fixed weekdays.
 */
export const B3_REV7_AT = '2026-12-16T00:00:00.000Z'
/**
 * Rev 8 (2026-12-17): workout names carry the block number (משיכה A3) and Pull B3
 * gets Archer Pull-ups instead of L-Sit Pull-ups (no room on the rack). In place.
 */
export const B3_REV8_AT = '2026-12-17T07:00:00.000Z'
/** Rev 11 stamp: saved Russian Twist rows older than this go back to 2.5 kg once. */
export const B3_REV11_AT = '2026-12-18T07:40:00.000Z'
/*
 * Rev 9 (2026-12-17): every workout holds exactly six exercises. Lineups change
 * in place; rows that stay keep their id, sets, weights and notes.
 *
 * Rev 10 (2026-12-17): a pull workout of another block in slot 3 is put back to
 * משיכה B3. Nothing else in the plan is touched.
 *
 * Rev 11 (2026-12-18): Push B3 opens with Wall HSPU again (its duplicate of Push
 * A3's pseudo planche goes), and the Russian Twist of Pull B3 is back on 2.5 kg.
 */

const CHINUP_WEIGHTED_NAME = 'מתח בסופינציה עם משקל'
const ARCHER_NAME = 'מתח קשת (Archer Pull-ups)'
const LSIT_PULLUP_RE = /l-sit pull-?ups?/i
const NEUTRAL_VOLUME_NAME = 'מתח בנים'
const DUMBBELL_ROW_NAME = 'חתירה ביד אחת עם משקולת יד (Single-Arm Dumbbell Row)'
export const WALL_HSPU_NAME = 'Wall HSPU טווח מלא, חזה לקיר (Full Chest-to-Wall HSPU)'

type B3Set = [weightKg: number | null, reps: number]

/**
 * Block 3 exercise with per-set defaults. Stamped so older global "save as
 * default" rows of a same-named exercise don't override the new prescription.
 */
function b3(
  ex: Omit<SeedExercise, 'defaultSets' | 'defaultsUpdatedAt'>,
  perSet?: B3Set[],
  stamp: string = B3_UPDATED_AT,
): SeedExercise {
  if (!perSet?.length) return ex
  const [firstWeight, firstReps] = perSet[0]
  return {
    ...ex,
    defaultWeightKg: firstWeight,
    defaultReps: firstReps,
    defaultSets: perSet.map(([weightKg, reps], i) => ({ setNumber: i + 1, weightKg, reps })),
    defaultsUpdatedAt: stamp,
  }
}

function repeatSet(count: number, weightKg: number | null, reps: number): B3Set[] {
  return Array.from({ length: count }, (): B3Set => [weightKg, reps])
}

const LATERAL_RAISES_NAME = 'הרחקות לצדדים (Lateral Raises)'
const CALIBRATE = 'משקל פתיחה מוצע: מכיילים באימון הראשון ל-RIR 2.'

const ONE_ARM_HANG: SeedExercise = b3(
  {
    name: 'תלייה אקטיבית בשכמות ביד אחת',
    sets: 2,
    reps: '18 שניות לכל יד',
    rest: '1.5 דקות',
    weight: BW,
    metric: 'seconds',
    progression: '23 שניות',
    notes: 'שכמה אסופה למטה, Core מוחזק.',
  },
  repeatSet(2, null, 18),
  B3_REV7_AT,
)

const WIPERS: SeedExercise = b3(
  {
    name: 'וישרים על המוט (Hanging Windshield Wipers)',
    sets: 2,
    reps: '8',
    rest: '1.5 דקות',
    weight: BW,
    metric: 'reps',
    progression: '2×10',
    notes: 'רגליים ישרות או ברכיים כפופות בשליטה.',
  },
  repeatSet(2, null, 8),
  B3_REV7_AT,
)

const EXPLOSIVE_DECLINE: SeedExercise = b3(
  {
    name: 'שכיבות סמיכה מתפרצות בשיפוע שלילי (ניתוק מלא)',
    sets: 2,
    reps: '15',
    rest: '2 דקות',
    weight: BW,
    metric: 'reps',
    effortTag: 'explosive',
    progression: 'גובה / מחיאה',
    notes: 'ניתוק מקסימלי וגובה. רגליים מוגבהות, מנוחה מלאה בין סטים.',
  },
  repeatSet(2, null, 15),
  B3_REV7_AT,
)

const INCLINE_DB_PRESS: SeedExercise = b3(
  {
    name: 'לחיצת חזה בשיפוע חיובי עם משקולות (30 מעלות)',
    sets: 3,
    reps: '6-10',
    rest: '2 דקות',
    weight: '20 ק"ג בכל יד',
    metric: 'reps',
    progression: '3×10 ← 22 ק"ג ← 24 ק"ג. ב-24×10 כדאי לרכוש ידיות כבדות יותר',
    notes: CALIBRATE,
  },
  repeatSet(3, 20, 6),
  B3_REV7_AT,
)

const B_STANCE_RDL: SeedExercise = b3(
  {
    name: 'דדליפט רומני בעמידת B עם 2 משקולות (B-Stance RDL)',
    sets: 3,
    reps: '8 לכל רגל',
    rest: '2 דקות',
    weight: '20 ק"ג בכל יד',
    metric: 'reps',
    progression: '24 ק"ג ← חזרות',
    notes: `רוב המשקל על הרגל הקדמית, האחורית רק מייצבת. ${CALIBRATE}`,
  },
  repeatSet(3, 20, 8),
  B3_REV7_AT,
)

const PSEUDO_PLANCHE: SeedExercise = b3(
  {
    name: 'שכיבות סמיכה פסאודו-פלאנש (Pseudo Planche Push-ups)',
    sets: 3,
    reps: '10-12',
    rest: '2 דקות',
    weight: BW,
    metric: 'reps',
    progression: '3×12 ← הישענות עמוקה יותר',
  },
  repeatSet(3, null, 10),
  B3_REV7_AT,
)

/** Stamped at rev 11 (back to 2.5 kg once); anything saved or logged after that wins. */
const RUSSIAN_TWIST: SeedExercise = b3(
  {
    name: 'טוויסט רוסי עם משקולת (Russian Twist)',
    sets: 3,
    reps: '12',
    rest: '1.5 דקות',
    weight: '2.5 ק"ג',
    metric: 'reps',
    progression: '3×15 ← 5 ק"ג',
    notes: 'הסיבוב מגיע מהחזה, בשליטה לשני הצדדים.',
  },
  repeatSet(3, 2.5, 12),
  B3_REV11_AT,
)

/** Push A and Push B differ only in exercise 4. */
function pushLineup(fourth: SeedExercise): SeedExercise[] {
  return [
    b3(
      {
        // Push skill slot (1 in, 1 out): the focused push stage takes this place.
        name: WALL_HSPU_NAME,
        sets: 4,
        reps: "1-2 + ירידה איטית 5 שנ'",
        rest: '2.5 דקות',
        weight: BW,
        metric: 'reps',
        effortTag: 'peak_strength',
        progression: '4×2 נקי ← 4×3',
        notes: 'בסוף כל סט: ירידה איטית אחת של 5 שניות. אם לא הולך, הגיבוי הוא Pike ברגליים מוגבהות.',
      },
      repeatSet(4, null, 1),
      B3_REV7_AT,
    ),
    b3(
      {
        name: 'מקבילים כבד (פירמידה הפוכה)',
        sets: 3,
        reps: '2 / 4 / 6',
        rest: '3 דקות',
        weight: '25 / 22.5 / 17.5 ק"ג',
        metric: 'reps',
        effortTag: 'peak_strength',
        progression: 'קודם 25×3 בסט העליון, אז 27.5×2',
        notes: 'פירמידה הפוכה: 25×2, 22.5×4, 17.5×6. כתפיים מטה, טווח מלא.',
      },
      [
        [25, 2],
        [22.5, 4],
        [17.5, 6],
      ],
      B3_REV7_AT,
    ),
    b3(
      {
        name: 'סקוואט בולגרי עם משקולות יד',
        sets: 3,
        reps: '6-10 לכל רגל',
        rest: '2 דקות',
        weight: '11.5 ק"ג בכל יד',
        metric: 'reps',
        effortTag: 'peak_strength',
        progression: '3×10 ← 12.5 ק"ג',
      },
      repeatSet(3, 11.5, 6),
      B3_REV7_AT,
    ),
    fourth,
    b3(
      {
        name: LATERAL_RAISES_NAME,
        sets: 4,
        reps: '10-15',
        rest: '1 דקה',
        weight: '9 ק"ג',
        metric: 'reps',
        progression: '4×15 ← 10 ק"ג',
      },
      repeatSet(4, 9, 10),
      B3_REV7_AT,
    ),
    b3(
      {
        name: 'פשיטת מרפקים מעל הראש עם משקולת אחת (Overhead Triceps Extension)',
        sets: 2,
        reps: '10-12',
        rest: '1 דקה',
        weight: '14 ק"ג',
        metric: 'reps',
        progression: '2×12 ← +2 ק"ג',
        notes: `שתי ידיים על משקולת אחת, מרפקים צמודים לראש. ${CALIBRATE}`,
      },
      repeatSet(2, 14, 10),
      B3_REV7_AT,
    ),
  ]
}

/** Block 3 (12 weeks), weeks 6-12 prescription; benchmark testing in week 12. */
const BLOCK_3_TEMPLATES: WorkoutTemplate[] = [
  {
    ...template('tpl-b3-pull', 'משיכה A3', [
      b3(
        {
          name: NEUTRAL_VOLUME_NAME,
          sets: 3,
          reps: '2 / 4 / 6',
          rest: '3 דקות',
          weight: '25 / 20 / 15 ק"ג',
          metric: 'reps',
          effortTag: 'peak_strength',
          progression: '27.5×2',
          notes: 'פירמידה הפוכה: 25×2, 20×4, 15×6.',
        },
        [
          [25, 2],
          [20, 4],
          [15, 6],
        ],
        B3_REV7_AT,
      ),
      b3(
        {
          name: DUMBBELL_ROW_NAME,
          sets: 3,
          reps: '8 לכל יד',
          rest: '2 דקות',
          weight: '20.5 ק"ג',
          metric: 'reps',
          progression: '22.5×8 או 20.5×10',
          notes: 'משיכה צמודה למותן, עצירה קצרה בשיא הכיווץ',
        },
        repeatSet(3, 20.5, 8),
        B3_REV7_AT,
      ),
      B_STANCE_RDL,
      ONE_ARM_HANG,
      b3(
        {
          name: 'כפיפות פטיש / Zottman Curls עם משקולות יד',
          sets: 2,
          reps: '8',
          rest: '1.5 דקות',
          weight: '11.5 ק"ג',
          metric: 'reps',
          progression: '11.5×10 ואז 12.5×8',
          notes: 'עלייה באחיזת פטיש, סיבוב למעלה וירידה איטית באחיזה הפוכה (Zottman).',
        },
        repeatSet(2, 11.5, 8),
        B3_REV7_AT,
      ),
      WIPERS,
    ]),
    sessionIntensity: 'heavy',
  },
  {
    ...template('tpl-b3-push', 'דחיפה A3', pushLineup(PSEUDO_PLANCHE)),
    sessionIntensity: 'heavy',
  },
  {
    ...template('tpl-b3-pull-b', 'משיכה B3', [
      b3(
        {
          // Pull skill slot (1 in, 1 out): a focused pull stage takes this place.
          name: CHINUP_WEIGHTED_NAME,
          sets: 3,
          reps: '2 / 4 / 6',
          rest: '3 דקות',
          weight: '30 / 27.5 / 22.5 ק"ג',
          metric: 'reps',
          effortTag: 'peak_strength',
          progression: '32.5×2',
          notes: 'פירמידה הפוכה: 30×2, 27.5×4, 22.5×6. סנטר מעל המוט בשליטה מלאה.',
        },
        [
          [30, 2],
          [27.5, 4],
          [22.5, 6],
        ],
        B3_REV7_AT,
      ),
      b3(
        {
          name: ARCHER_NAME,
          sets: 3,
          reps: '4–6',
          rest: '2 דקות',
          weight: BW,
          metric: 'reps',
          progression: '3×6',
        },
        repeatSet(3, null, 4),
        B3_REV8_AT,
      ),
      B_STANCE_RDL,
      b3(
        {
          name: 'כפיפת מרפקים בישיבה בשיפוע + החזקה ב-90°',
          sets: 2,
          reps: '6',
          rest: '1.5 דקות',
          weight: '16 ק"ג',
          metric: 'reps',
          progression: '2×8',
          notes: 'מרפקים סטטיים. החזקה ב-90 מעלות בסוף הסט.',
        },
        repeatSet(2, 16, 6),
        B3_REV7_AT,
      ),
      ONE_ARM_HANG,
      RUSSIAN_TWIST,
    ]),
    sessionIntensity: 'heavy',
  },
  {
    ...template('tpl-b3-push-b', 'דחיפה B3', pushLineup(INCLINE_DB_PRESS)),
    sessionIntensity: 'heavy',
  },
  {
    // Light loads here are intentional (RIR 1-2), never a regression.
    ...template('tpl-b3-combo', 'משולב 3', [
      b3(
        {
          name: 'מתח מתפרץ גבוה (High Pull-ups)',
          sets: 3,
          reps: '4-5',
          rest: '2 דקות',
          weight: BW,
          metric: 'reps',
          effortTag: 'explosive',
          notes: 'משיכה מתפרצת לגובה בטן עליונה.',
        },
        repeatSet(3, null, 4),
        B3_REV7_AT,
      ),
      b3(
        {
          name: 'מתח חזה מתפרץ בפרונציה (Chest To Bar)',
          sets: 2,
          reps: '4',
          rest: '2 דקות',
          weight: '10 ק"ג',
          metric: 'reps',
          effortTag: 'explosive',
          notes: 'עלייה מתפרצת עד נגיעת חזה בבר בכל חזרה.',
        },
        repeatSet(2, 10, 4),
        B3_REV7_AT,
      ),
      EXPLOSIVE_DECLINE,
      b3(
        {
          name: "ג'אמפ סקוואט עם משקולות יד (Dumbbell Jump Squat)",
          sets: 3,
          reps: '5',
          rest: '2 דקות',
          weight: '8 ק"ג בכל יד',
          metric: 'reps',
          effortTag: 'explosive',
          notes: `מהירות מקסימלית בכל חזרה. ${CALIBRATE}`,
        },
        repeatSet(3, 8, 5),
        B3_REV7_AT,
      ),
      b3(
        {
          name: LATERAL_RAISES_NAME,
          sets: 4,
          reps: '12-15',
          rest: '1 דקה',
          weight: '8 ק"ג',
          metric: 'reps',
          effortTag: 'controlled_volume',
          // Lighter than on push days by design; must not share their saved weight.
          fixedPrescription: true,
        },
        repeatSet(4, 8, 12),
        B3_REV7_AT,
      ),
      b3(
        {
          name: 'Toes To Bar (TTB)',
          sets: 3,
          reps: '8-10',
          rest: '1.5 דקות',
          weight: BW,
          metric: 'reps',
          notes: 'הרמת רגליים ישרות עד המוט.',
        },
        repeatSet(3, null, 8),
        B3_REV7_AT,
      ),
    ]),
    sessionIntensity: 'controlled',
  },
  template('tpl-b3-mini-handstand', 'מיני-סשן: עמידת ידיים', [
    {
      name: 'משיכות עקבים/בהונות מהקיר בעמידת ידיים (Heel & Toe Pulls)',
      sets: 1,
      reps: "6-8 ניסיונות × 5-20 שנ'",
      weight: BW,
      metric: 'reps',
      notes: 'גב לקיר. מנתקים בעדינות את הרגליים ומחפשים איזון באצבעות.',
    },
    {
      name: 'תרגול עלייה בבעיטה ליד הקיר (Kick-up Practice)',
      sets: 1,
      reps: '10 ניסיונות',
      weight: BW,
      metric: 'reps',
      notes: 'בעיטה רכה, הקיר רק ביטחון.',
    },
  ]),
  template('tpl-b3-mini-split', 'מיני-סשן: שפגאט רחב', [
    {
      name: 'מתיחת צפרדע + נדנודי מקרבים (Frog Stretch)',
      sets: 2,
      reps: "10 נדנודים + 60 שנ' החזקה",
      weight: BW,
      metric: 'reps',
      notes: 'ברכיים רחבות, אגן נסוג לאחור בשליטה. בלי כאב בברך או במפשעה.',
    },
    {
      name: 'ישיבה בפישוק עם הטיה קדימה (Pancake)',
      sets: 3,
      reps: "45 שניות + 10 שנ' כיווץ",
      weight: BW,
      metric: 'seconds',
      notes: 'גב ארוך, ההטיה מהאגן ולא מהגב.',
    },
  ]),
]

/** Built-in library templates (stable ids for seeding). */
export const SEED_WORKOUT_TEMPLATES: WorkoutTemplate[] = [
  template('tpl-b1-pull', 'משיכה 1', [
    {
      name: 'מתח מתפרץ בפרונציה (אחיזה רגילה)',
      sets: 3,
      reps: '5',
      rest: '2-3 דקות',
      weight: BW,
      notes: 'עליה מהירה וגבוהה ככל הניתן, ירידה איטית 5 שניות.',
    },
    {
      name: 'מתח בפרונציה עם משקל (Negatives)',
      sets: 2,
      reps: '2-3',
      rest: '2-3 דקות',
      weight: '10 ק"ג',
      notes: 'עליה להתחלה מעל המוט וירידה איטית מאוד (5-7 שניות) עד נעילה מלאה.',
    },
    {
      name: 'נעילה ב-90 מעלות על המתח בסופינציה',
      sets: 2,
      reps: '15 שניות',
      rest: '2 דקות',
      weight: BW,
      notes: 'נעילה סטטית ב-90 מעלות, מתח שרירי.',
    },
    {
      name: 'חתירה בפולי תחתון - אחיזת הגה',
      sets: 3,
      reps: '12',
      rest: '1-2 דקות',
      weight: 'משקל מתאים לדרישה',
      notes: 'גב זקוף, משיכה עם המרפקים לאחור לכיוון הבטן.',
    },
    {
      name: 'כפיפת מרפקים בישיבה בשיפוע',
      sets: 3,
      reps: '8-12',
      rest: '1-2 דקות',
      weight: 'מתאים',
      notes: 'מרפקים סטטיים צמודים לגוף.',
    },
    {
      name: 'כפיפות בטן ואופניים',
      sets: 2,
      reps: '30 שניות כפיפות + 30 שניות אופניים',
      rest: '1-2 דקות',
      weight: BW,
    },
  ]),
  template('tpl-b1-push', 'דחיפה 1', [
    {
      name: 'מקבילים',
      sets: 3,
      reps: '6',
      rest: '2-3 דקות',
      weight: '7.5 ק"ג',
      notes: 'ממצב של ידיים ישרות ירידה ל-90 מעלות במרפקים.',
    },
    {
      name: 'לחיצת חזה בשיפוע חיובי עם משקולות (30 מעלות)',
      sets: 3,
      reps: '8-10',
      rest: '2 דקות',
      weight: 'מתאים לדרישה',
    },
    {
      name: 'שכיבות סמיכה מתפרצות',
      sets: 3,
      reps: '8-12',
      rest: '1-2 דקות',
      weight: BW,
      notes: 'בכל חזרה ניתוק של פלג הגוף העליון מהקרקע.',
    },
    {
      name: 'לחיצת כתפיים עם משקולות יד בישיבה',
      sets: 3,
      reps: '8-12',
      rest: '1-2 דקות',
      weight: 'מתאים',
    },
    {
      name: 'עלייה מברכיים לסקוואט (Kneeling Jump Squat)',
      sets: 3,
      reps: '6',
      rest: '1-2 דקות',
      weight: BW,
      notes: 'ישיבה על הברכיים, דחיפה חזקה של האגן קדימה ונחיתה בסקוואט.',
    },
    {
      name: 'וול סיט (Wall Sit)',
      sets: 3,
      reps: '30 שניות',
      rest: '1-2 דקות',
      weight: BW,
      notes: 'גב צמוד לקיר, ברכיים ב-90 מעלות שלא עוברות את קו האצבעות.',
    },
  ]),
  template('tpl-b1-combo', 'משולב 1', [
    {
      name: 'מתח פרונציה',
      sets: 3,
      reps: '6',
      rest: '2-3 דקות',
      weight: BW,
      notes: 'אחיזה רגילה, מתלייה פסיבית עד שהסנטר עובר את המתח.',
    },
    {
      name: 'נעילה ב-90 מעלות על המתח בסופינציה',
      sets: 2,
      reps: '12 שניות',
      rest: '2 דקות',
      weight: BW,
      notes: 'החזקה סטטית ב-90 מעלות.',
    },
    {
      name: 'חתירה במכונה / כבלים',
      sets: 3,
      reps: '12',
      rest: '1-2 דקות',
      weight: 'מתאים',
      notes: 'גב זקוף, משיכה עם המרפקים לאחור לכיוון הבטן.',
    },
    {
      name: 'מקבילים',
      sets: 3,
      reps: '6-8',
      rest: '2-3 דקות',
      weight: '5-7.5 ק"ג',
      notes: 'ירידה ל-90 מעלות.',
    },
    {
      name: 'שכיבות שמיכה מתפרצות',
      sets: 3,
      reps: '8-12',
      rest: '1-2 דקות',
      weight: BW,
      notes: 'ניתוק פלג גוף עליון מהרצפה.',
    },
    {
      name: 'פשיטת מרפקים בחבל פולי',
      sets: 3,
      reps: '10-12',
      rest: '1-2 דקות',
      weight: 'מתאים',
    },
  ]),
  template('tpl-b2-pull', 'משיכה 2', [
    {
      name: 'מתח נקי סופינציה פירמידה',
      sets: 3,
      reps: 'סט 1: 6 (17.5 ק"ג), סט 2: 4 (25 ק"ג), סט 3: 2-3 (32.5 ק"ג)',
      rest: '3-4 דקות',
      weight: 'פירמידה עולה (17.5-32.5 ק"ג)',
      notes:
        'סט 1 משקל ל-6 חזרות, סט 2 מעלה משקל ויורד ל-4 חזרות, סט 3 מעלה משקל ויורד ל-2-3 חזרות.',
    },
    {
      name: 'מתח "קשת" (Archer Pullups)',
      sets: 3,
      reps: '2-3 לכל צד',
      rest: '3 דקות',
      weight: BW,
      notes: 'יד אחת מושכת, השנייה מתיישרת הצידה. מינימום סיוע מהיד הישרה.',
    },
    {
      name: 'מתח חזה פרונציה',
      sets: 3,
      reps: '6',
      rest: '3 דקות',
      weight: 'מתחיל במשקל גוף',
      notes: 'נגיעה עם החזה (קו פטמות) בבר בכל חזרה.',
    },
    {
      name: 'תלייה אקטיבית בשכמות ביד אחת',
      sets: 2,
      reps: '10 שניות כל צד',
      rest: '1-2 דקות',
      weight: BW,
      notes:
        'שכמה אסופה למטה (Shoulder Packing), Core מוחזק חזק למניעת סיבוב הגוף.',
    },
    {
      name: 'כפיפת מרפקים בישיבה בשיפוע',
      sets: 3,
      reps: '10',
      rest: '1-2 דקות',
      weight: 'מתאים',
      notes: 'מרפקים סטטיים צמודים לגוף.',
    },
    {
      name: 'Toes To Bar (TTB)',
      sets: 3,
      reps: '6-8',
      rest: '1-2 דקות',
      weight: BW,
      notes: 'עלייה בשליטה, ללא תנופה, בטן אסופה לכל אורך התנועה.',
    },
  ]),
  template('tpl-b2-push', 'דחיפה 2', [
    {
      name: 'מקבילים',
      sets: 3,
      reps: '12',
      rest: '2-3 דקות',
      weight: BW,
      notes: 'ירידה ל-90 מעלות במרפקים בכל חזרה.',
    },
    {
      name: 'מקבילים - טמפו',
      sets: 3,
      reps: '5',
      rest: '3 דקות',
      weight: BW,
      notes:
        'ירידה איטית של 3 שניות, עצירה קצרה בתחתית, עלייה מתפרצת, כתפיים מטה.',
    },
    {
      name: 'לחיצת כתפיים בעמידת ידיים על קיר (Wall Handstand Pushup)',
      sets: 3,
      reps: '6',
      rest: '2-3 דקות',
      weight: BW,
      notes: 'חזה לכיוון הקיר.',
    },
    {
      name: 'שכיבות שמיכה מתפרצות בשיפוע שלילי',
      sets: 3,
      reps: '10',
      rest: '1-2 דקות',
      weight: BW,
      notes: 'רגליים על ספסל/קופסה, ניתוק פלג הגוף העליון בכל חזרה.',
    },
    {
      name: "ג'אמפ סקוואט",
      sets: 3,
      reps: '12',
      rest: '2 דקות',
      weight: 'פלטה 5 ק"ג בידיים',
      notes: 'ניתוק מקסימלי בכל קפיצה ונחיתה רכה ישר לתוך סקוואט.',
    },
    {
      name: 'סקוואט בולגרי (Bulgarian Split Squat)',
      sets: 2,
      reps: '8–10',
      rest: '1.5–2 דקות',
      weight: BW,
      notes:
        '2 סטים לכל רגל. ירידה מבוקרת (2–3 שניות) ועלייה יציבה, טווח תנועה מלא. התחלה ממשקל גוף והעלאת עומס הדרגתית.',
    },
  ]),
  template('tpl-b2-combo', 'משולב 2', [
    {
      name: 'מתח פרונציה',
      sets: 4,
      reps: '4',
      rest: '3-4 דקות',
      weight: '25 ק"ג',
      notes: 'טווח תנועה מלא.',
    },
    {
      name: 'מתח חזה בפרונציה',
      sets: 3,
      reps: '6',
      rest: '3 דקות',
      weight: 'מתחיל במשקל גוף',
      notes: 'נגיעה עם החזה (קו פטמות) בבר בכל חזרה.',
    },
    {
      name: 'מקבילים',
      sets: 4,
      reps: '12',
      rest: '3 דקות',
      weight: BW,
      notes: 'ממצב של ידיים ישרות ירידה ל-90 מעלות.',
    },
    {
      name: 'Archer Push-ups (שכיבות שמיכה קשת)',
      sets: 3,
      reps: '4 לכל צד',
      rest: '2 דקות',
      weight: BW,
      notes: 'ירידה לסירוגין לכל צד כשהיד השנייה נשארת ישרה לחלוטין.',
    },
    {
      name: 'הרמת ברכיים בהחזקה על מקבילים (Dips Hold Knee Raises)',
      sets: 3,
      reps: '12',
      rest: '1-2 דקות',
      weight: BW,
      notes: 'החזקה סטטית במקבילים, אם קל ניתן לבצע ברגליים ישרות.',
    },
  ]),
  template('tpl-swim', 'אימון שחייה / אירובי', [
    {
      name: 'שחייה חופשית',
      sets: 1,
      reps: '20–30 דק׳',
      notes: 'קצב נוח / אירובי',
    },
    {
      name: 'אינטרוולים',
      sets: 6,
      reps: '50–100מ׳',
      rest: '30–45 שניות',
    },
    { name: 'קיק / טכניקה', sets: 4, reps: '25–50מ׳' },
  ]),
  ...BLOCK_3_TEMPLATES,
]

const LEGACY_TEMPLATE_IDS = new Set(['tpl-push', 'tpl-pull'])
const LEGACY_TEMPLATE_NAMES = new Set(['אימון דחיפה', 'אימון משיכה', 'אימון משולב'])
const OBSOLETE_PROGRAM_IDS = new Set(['program-bulk', 'program-cut'])
const OBSOLETE_PROGRAM_NAMES = new Set(['תוכנית מסה', 'תוכנית חיטוב'])

export const OFFICIAL_PROGRAM_IDS = ['program-block-1', 'program-block-2', 'program-block-3'] as const
export const DEFAULT_ACTIVE_PROGRAM_ID = 'program-block-3' as const
export const DEFAULT_ACTIVE_BLOCK_NAME = 'בלוק 3'

export type OfficialBlock = 1 | 2 | 3
const OFFICIAL_TEMPLATE_IDS = [
  'tpl-b1-pull',
  'tpl-b1-push',
  'tpl-b1-combo',
  'tpl-b2-pull',
  'tpl-b2-push',
  'tpl-b2-combo',
  'tpl-b3-pull',
  'tpl-b3-push',
  'tpl-b3-combo',
  'tpl-b3-pull-b',
  'tpl-b3-push-b',
  'tpl-b3-mini-handstand',
  'tpl-b3-mini-split',
]

/** Bump to force the official plan onto existing local + Supabase state again. */
export const OFFICIAL_PLAN_VERSION = 7

/** Same exercise name always maps to the same demo across the PDFs. */
const SEED_MEDIA_BY_NAME = new Map(
  SEED_WORKOUT_TEMPLATES.flatMap((t) => t.exercises)
    .filter((ex) => ex.imageUrl)
    .map((ex) => [ex.name, { imageUrl: ex.imageUrl, mediaUrl: ex.mediaUrl }]),
)

function withSeedMedia(ex: Exercise): Exercise {
  if (ex.imageUrl) return ex
  const media = SEED_MEDIA_BY_NAME.get(ex.name.trim())
  if (!media) return ex
  return { ...ex, imageUrl: media.imageUrl, mediaUrl: ex.mediaUrl ?? media.mediaUrl }
}

const SINGLE_LEG_WALL_SIT_RE = /וול סיט רגל אחת|single leg wall sit/i

const BULGARIAN_SPLIT_SQUAT: Omit<Exercise, 'id'> = {
  name: 'סקוואט בולגרי (Bulgarian Split Squat)',
  sets: 2,
  reps: '8–10',
  rest: '1.5–2 דקות',
  weight: BW,
  notes:
    '2 סטים לכל רגל. ירידה מבוקרת (2–3 שניות) ועלייה יציבה, טווח תנועה מלא. התחלה ממשקל גוף והעלאת עומס הדרגתית.',
}

function patchWallSitExercise(ex: Exercise): { exercise: Exercise; changed: boolean } {
  if (!SINGLE_LEG_WALL_SIT_RE.test(ex.name)) return { exercise: ex, changed: false }
  return {
    exercise: {
      ...ex,
      ...BULGARIAN_SPLIT_SQUAT,
      id: ex.id,
      imageUrl: undefined,
      mediaUrl: undefined,
    },
    changed: true,
  }
}

function patchExerciseList(exercises: Exercise[]): { exercises: Exercise[]; changed: boolean } {
  let changed = false
  const next = exercises.map((ex) => {
    const patched = patchWallSitExercise(ex)
    if (patched.changed) changed = true
    return patched.exercise
  })
  return { exercises: next, changed }
}

/** Swap Single-Leg Wall Sit for Bulgarian Split Squat. Idempotent. */
export function replaceSingleLegWallSitInPlan(
  state: WorkoutPlanState,
): WorkoutPlanState & { changed: boolean } {
  let changed = false
  const programs = state.programs.map((program) => {
    let programChanged = false
    const days = program.days.map((day) => {
      const sessions = (day.sessions ?? []).map((session) => {
        const patched = patchExerciseList(session.exercises)
        if (patched.changed) programChanged = true
        return { ...session, exercises: patched.exercises }
      })
      const standalone = patchExerciseList(day.exercises ?? [])
      if (standalone.changed) programChanged = true
      return { ...day, sessions, exercises: standalone.exercises }
    })
    if (!programChanged) return program
    changed = true
    return {
      ...program,
      days,
      updatedAt: new Date().toISOString(),
      planVersion: Math.max(program.planVersion ?? 0, OFFICIAL_PLAN_VERSION),
    }
  })

  const templates = state.templates.map((template) => {
    const patched = patchExerciseList(template.exercises)
    if (!patched.changed) return template
    changed = true
    return {
      ...template,
      exercises: patched.exercises,
      updatedAt: new Date().toISOString(),
    }
  })

  return { ...state, programs, templates, changed }
}

function sessionFromSeed(templateId: string): DaySession {
  const tpl = SEED_WORKOUT_TEMPLATES.find((t) => t.id === templateId)
  if (!tpl) throw new Error(`Unknown seed template: ${templateId}`)
  return {
    id: uid(),
    name: tpl.name,
    sourceTemplateId: tpl.id,
    ...(tpl.sessionIntensity ? { sessionIntensity: tpl.sessionIntensity } : {}),
    exercises: tpl.exercises.map((ex) => ({ ...ex, id: uid() })),
  }
}

const FOCUS_BY_KIND = {
  pull: 'כוח משיכה',
  push: 'כוח דחיפה ורגליים',
  combo: 'כוח עליון משולב',
} as const

type DayKind = keyof typeof FOCUS_BY_KIND | 'rest'

/** Blocks 1-2 order; a rest entry is only a spacer, the sequence skips it. */
const OFFICIAL_WEEK: DayKind[] = ['pull', 'push', 'pull', 'rest', 'push', 'combo', 'rest']

/**
 * Block 3 sequence (single source of truth): the next workout is the next one
 * here, whatever the weekday. The two closing slots are rest / mini-session days.
 */
const BLOCK3_SEQUENCE: readonly { templateId: string; kind: Exclude<DayKind, 'rest'> }[] = [
  { templateId: 'tpl-b3-pull', kind: 'pull' },
  { templateId: 'tpl-b3-push', kind: 'push' },
  { templateId: 'tpl-b3-pull-b', kind: 'pull' },
  { templateId: 'tpl-b3-push-b', kind: 'push' },
  { templateId: 'tpl-b3-combo', kind: 'combo' },
]

/** Low-intensity templates for rest days (handstand, middle split). */
export const MINI_SESSION_TEMPLATE_IDS = ['tpl-b3-mini-handstand', 'tpl-b3-mini-split'] as const

/** Built-in block behind a program; null for a block the user opened. */
export function officialBlockForProgram(programId: string): OfficialBlock | null {
  const i = (OFFICIAL_PROGRAM_IDS as readonly string[]).indexOf(programId)
  return i < 0 ? null : ((i + 1) as OfficialBlock)
}

/** Fresh official weekday from the built-in weekly schedule. */
export function officialDayFor(
  dayNumber: number,
  block: OfficialBlock = 1,
): WorkoutDay {
  const days = weekDays(block)
  return days.find((d) => d.dayNumber === dayNumber) ?? days[0]
}

function weekDays(block: OfficialBlock): WorkoutDay[] {
  if (block === 3) {
    return WEEKDAYS.map((title, i) => {
      const item = BLOCK3_SEQUENCE[i]
      const base = { id: `day-${i + 1}`, dayNumber: i + 1, title, exercises: [] }
      return item
        ? { ...base, focus: FOCUS_BY_KIND[item.kind], isRest: false, sessions: [sessionFromSeed(item.templateId)] }
        : { ...base, focus: 'מנוחה', isRest: true, sessions: [] }
    })
  }
  return OFFICIAL_WEEK.map((kind, i) => {
    const dayNumber = i + 1
    const base = { id: `day-${dayNumber}`, dayNumber, title: WEEKDAYS[i], exercises: [] }
    if (kind === 'rest') {
      return { ...base, focus: 'מנוחה', isRest: true, sessions: [] }
    }
    return {
      ...base,
      focus: FOCUS_BY_KIND[kind],
      isRest: false,
      sessions: [sessionFromSeed(`tpl-b${block}-${kind}`)],
    }
  })
}

export function createOfficialPrograms(): WorkoutProgram[] {
  const now = new Date().toISOString()
  return ([1, 2, 3] as const).map((block, i) => ({
    id: OFFICIAL_PROGRAM_IDS[i],
    name: `בלוק ${block}`,
    days: weekDays(block),
    updatedAt: now,
    planVersion: OFFICIAL_PLAN_VERSION,
    ...(block === 3 ? { rxRev: BLOCK3_RX_REV } : { archivedAt: now }),
  }))
}

export type WorkoutPlanState = {
  programs: WorkoutProgram[]
  templates: WorkoutTemplate[]
  activeProgramId: string
}

const isObsoleteProgram = (p: WorkoutProgram) =>
  OBSOLETE_PROGRAM_IDS.has(p.id) || OBSOLETE_PROGRAM_NAMES.has(p.name.trim())

const isLegacyTemplate = (t: WorkoutTemplate) =>
  LEGACY_TEMPLATE_IDS.has(t.id) || LEGACY_TEMPLATE_NAMES.has(t.name.trim())

/** True when there are no blocks yet or library templates are missing. A deleted block stays deleted. */
export function isStalePlan(state: Omit<WorkoutPlanState, 'activeProgramId'>): boolean {
  const templateIds = new Set(state.templates.map((t) => t.id))
  return (
    state.programs.some(isObsoleteProgram) ||
    !state.programs.length ||
    state.templates.some(isLegacyTemplate) ||
    !OFFICIAL_TEMPLATE_IDS.every((id) => templateIds.has(id))
  )
}

/** Fill missing official programs/templates without overwriting user edits. */
export function ensureOfficialPlan(state: WorkoutPlanState): WorkoutPlanState {
  const keptPrograms = state.programs
    .filter((p) => !isObsoleteProgram(p))
    .map((p) => backfillProgramMedia([p])[0])
  const programs = keptPrograms.length ? keptPrograms : createOfficialPrograms()

  const keptTemplates = state.templates
    .filter((t) => !isLegacyTemplate(t))
    .map((t) => ({ ...t, exercises: t.exercises.map(withSeedMedia) }))
  const haveTemplate = new Set(keptTemplates.map((t) => t.id))
  const templates = [
    ...structuredClone(SEED_WORKOUT_TEMPLATES).filter((t) => !haveTemplate.has(t.id)),
    ...keptTemplates,
  ]

  return {
    programs,
    templates,
    activeProgramId: resolveActiveProgramId({
      programs,
      templates,
      activeProgramId: state.activeProgramId,
    }),
  }
}

/** The block the user is training; Block 3 when none is marked. */
export function resolveActiveProgramId(state: WorkoutPlanState): string {
  const current = state.programs.find((p) => p.id === state.activeProgramId)
  if (current && !isPastBlock(current)) return current.id
  if (state.programs.some((p) => p.id === DEFAULT_ACTIVE_PROGRAM_ID)) {
    return DEFAULT_ACTIVE_PROGRAM_ID
  }
  return current?.id ?? state.programs[0]?.id ?? ''
}

/** Blocks 1 and 2 ended before the archive existed; running one again makes a copy. */
function isPastBlock(p: WorkoutProgram): boolean {
  return p.archivedAt != null || p.id === 'program-block-1' || p.id === 'program-block-2'
}

export function withDefaultBlockActive(state: WorkoutPlanState): WorkoutPlanState {
  const activeProgramId = resolveActiveProgramId(state)
  if (activeProgramId === state.activeProgramId) return state
  return { ...state, activeProgramId }
}

/**
 * Force the official Block 1 / Block 2 plan: fresh official programs and
 * library workouts, obsolete defaults removed, Block 2 active.
 * User-created programs and templates are kept.
 */
export function applyOfficialPlan(state: WorkoutPlanState): WorkoutPlanState {
  const official = createOfficialPrograms()
  const officialIds = new Set<string>(OFFICIAL_PROGRAM_IDS)
  const customPrograms = state.programs
    .filter((p) => !officialIds.has(p.id) && !isObsoleteProgram(p))
    .map((p) => backfillProgramMedia([p])[0])

  const seedIds = new Set(SEED_WORKOUT_TEMPLATES.map((t) => t.id))
  const customTemplates = state.templates
    .filter((t) => !seedIds.has(t.id) && !isLegacyTemplate(t))
    .map((t) => ({ ...t, exercises: t.exercises.map(withSeedMedia) }))

  return {
    programs: [...official, ...customPrograms],
    templates: [...structuredClone(SEED_WORKOUT_TEMPLATES), ...customTemplates],
    activeProgramId: DEFAULT_ACTIVE_PROGRAM_ID,
  }
}

/** Fill missing images/videos on saved program exercises that match a seed exercise. */
export function backfillProgramMedia(
  programs: WorkoutProgram[],
): WorkoutProgram[] {
  return programs.map((p) => ({
    ...p,
    days: p.days.map((d) => ({
      ...d,
      sessions: (d.sessions ?? []).map((s) => ({
        ...s,
        exercises: s.exercises.map(withSeedMedia),
      })),
      exercises: (d.exercises ?? []).map(withSeedMedia),
    })),
  }))
}

// ---------------------------------------------------------------------------
// Block 3 prescription migration (rev 1, 2026-11-25)
// ---------------------------------------------------------------------------

/**
 * Bump to re-apply the official Block 3 weekly schedule + Pull 3 / Push 3
 * prescriptions onto existing local + Supabase state. Stored on the program
 * (`rxRev`), so it runs once per account — the synced program carries the
 * marker to every other device. Logged workouts are never touched.
 */
export const BLOCK3_RX_REV = 11

const BLOCK3_SEED_IDS = {
  pull: 'tpl-b3-pull',
  pullB: 'tpl-b3-pull-b',
  push: 'tpl-b3-push',
  pushB: 'tpl-b3-push-b',
  combo: 'tpl-b3-combo',
} as const

function canonicalName(name: string): string {
  return name
    .normalize('NFKC')
    .toLocaleLowerCase('he')
    .replace(/["'״׳]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Fresh seed session; exercise ids are reused from the old plan when the name matches. */
function seedSessionKeepingIds(templateId: string, previous: Exercise[]): DaySession {
  const tpl = SEED_WORKOUT_TEMPLATES.find((t) => t.id === templateId)
  if (!tpl) throw new Error(`Unknown seed template: ${templateId}`)
  const byName = new Map(previous.map((ex) => [canonicalName(resolveExerciseAlias(ex.name)), ex]))
  const used = new Set<string>()
  return {
    id: uid(),
    name: tpl.name,
    sourceTemplateId: tpl.id,
    ...(tpl.sessionIntensity ? { sessionIntensity: tpl.sessionIntensity } : {}),
    exercises: tpl.exercises.map((ex) => {
      const prev = byName.get(canonicalName(ex.name))
      const id = prev && !used.has(prev.id) ? prev.id : uid()
      used.add(id)
      return {
        ...structuredClone(ex),
        id,
        ...(prev?.imageUrl && !ex.imageUrl ? { imageUrl: prev.imageUrl } : {}),
        ...(prev?.skillStageId ? { skillStageId: prev.skillStageId } : {}),
      }
    }),
  }
}

/**
 * Official Block 3 sequence + prescription, once per account (`rxRev`).
 * Exercise ids are reused by name and logged workouts are never touched, so the
 * history stays linked. The skill-slot reconciler then places focused stages.
 */
export function applyBlock3Prescription(state: WorkoutPlanState): WorkoutPlanState & { changed: boolean } {
  const program = state.programs.find((p) => p.id === DEFAULT_ACTIVE_PROGRAM_ID)
  const rev = program?.rxRev ?? 0
  if (!program || rev >= BLOCK3_RX_REV) return { ...state, changed: false }
  let current = rev < 7 ? renameExercisesInPlan(rebuildBlock3(state, program)) : state
  if (rev < 8) current = withNumberedBlock3(current)
  if (rev < 9) current = withSixExercises(current)
  current = withPullBInSlot3(current)
  if (rev < 11) current = withRev11Fixes(current)
  return { ...current, changed: true }
}

const HSPU_FAMILY_RE = /HSPU|Pike/i
const PSEUDO_PLANCHE_RE = /Pseudo Planche|פסאודו/i

/**
 * Rev 11: a Push B3 without any vertical push (Wall HSPU / its stages) that holds a
 * copy of the pseudo planche gets Wall HSPU back in slot 1 in place of that copy.
 * Push A3 keeps its pseudo planche; every other row stays as it is.
 */
function withWallHspuFirst(list: Exercise[], id: string): Exercise[] {
  if (list.some((ex) => HSPU_FAMILY_RE.test(ex.name))) return list
  const at = list.findIndex((ex) => PSEUDO_PLANCHE_RE.test(ex.name))
  if (at < 0) return list
  const seed = block3SeedExercises('pushB').find((ex) => ex.name === WALL_HSPU_NAME)!
  return [{ ...structuredClone(seed), id }, ...list.filter((_, i) => i !== at)]
}

/** Rev 11: the Russian Twist row takes its 2.5 kg prescription again (id, place and notes kept). */
function withRussianTwistRx(list: Exercise[]): Exercise[] {
  const key = canonicalName(resolveExerciseAlias(RUSSIAN_TWIST.name))
  const { sets, reps, weight, defaultWeightKg, defaultReps, defaultSets, defaultsUpdatedAt, progression } = RUSSIAN_TWIST
  const rx = { sets, reps, weight, defaultWeightKg, defaultReps, defaultSets, defaultsUpdatedAt, progression }
  const stale = (ex: Exercise) =>
    canonicalName(resolveExerciseAlias(ex.name)) === key && JSON.stringify(rx) !== JSON.stringify({
      sets: ex.sets, reps: ex.reps, weight: ex.weight, defaultWeightKg: ex.defaultWeightKg, defaultReps: ex.defaultReps,
      defaultSets: ex.defaultSets, defaultsUpdatedAt: ex.defaultsUpdatedAt, progression: ex.progression,
    })
  return list.some(stale) ? list.map((ex) => (stale(ex) ? { ...ex, ...rx } : ex)) : list
}

function withRev11Fixes(state: WorkoutPlanState): WorkoutPlanState {
  const pushB = SEED_WORKOUT_TEMPLATES.find((t) => t.id === BLOCK3_SEED_IDS.pushB)!
  const isPushB = (name: string, templateId?: string | null) =>
    templateId === BLOCK3_SEED_IDS.pushB || name.trim() === pushB.name
  const fix = (list: Exercise[], name: string, templateId: string | null | undefined, id: string) =>
    withRussianTwistRx(isPushB(name, templateId) ? withWallHspuFirst(list, id) : list)
  const now = new Date().toISOString()
  const templates = state.templates.map((t) => {
    const exercises = fix(t.exercises, t.name, t.id, `b3r11-${t.id}-1`)
    return exercises === t.exercises ? t : { ...t, exercises, updatedAt: now }
  })
  return {
    ...state,
    programs: state.programs.map((p) => {
      if (p.id !== DEFAULT_ACTIVE_PROGRAM_ID) return p
      const days = p.days.map((d) => {
        const sessions = (d.sessions ?? []).map((s) => {
          const exercises = fix(s.exercises, s.name, s.sourceTemplateId, `b3r11-${s.id}-1`)
          return exercises === s.exercises ? s : { ...s, exercises }
        })
        return sessions.some((s, i) => s !== d.sessions[i]) ? { ...d, sessions } : d
      })
      return { ...p, days, rxRev: BLOCK3_RX_REV, updatedAt: now }
    }),
    templates: templates.some((t, i) => t !== state.templates[i]) ? templates : state.templates,
  }
}

const BLOCK3_PULL_B_SLOT = 3

/**
 * Rev 10: slot 3 held a pull workout of another block ("משיכה 1"). The user's own
 * Pull B3 rows come back from the library template; other slots, the templates and
 * saved weights stay as they are. Ids are fixed, so every device builds the same plan.
 */
function withPullBInSlot3(state: WorkoutPlanState): WorkoutPlanState {
  const ids = new Set<string>(Object.values(BLOCK3_SEED_IDS))
  const names = new Set(SEED_WORKOUT_TEMPLATES.filter((t) => ids.has(t.id)).map((t) => t.name))
  const isForeignPull = (s: DaySession) =>
    !ids.has(s.sourceTemplateId ?? '') && !names.has(s.name.trim()) && /משיכה|pull/i.test(s.name)
  const templateId = BLOCK3_SEED_IDS.pullB
  const seed = SEED_WORKOUT_TEMPLATES.find((t) => t.id === templateId)!
  const own = state.templates.find((t) => t.id === templateId) ?? seed
  return {
    ...state,
    programs: state.programs.map((p) => {
      if (p.id !== DEFAULT_ACTIVE_PROGRAM_ID) return p
      const pool = p.days.flatMap((d) =>
        (d.sessions ?? []).filter((s) => ids.has(s.sourceTemplateId ?? '')).flatMap((s) => s.exercises),
      )
      const days = p.days.map((d) => {
        const sessions = d.sessions ?? []
        if (d.dayNumber !== BLOCK3_PULL_B_SLOT || !sessions.some(isForeignPull)) return d
        const kept = sessions.filter((s) => !isForeignPull(s))
        if (kept.some((s) => s.sourceTemplateId === templateId || s.name.trim() === seed.name)) {
          return { ...d, sessions: kept }
        }
        const restored: DaySession = {
          id: `b3r10-${templateId}`,
          name: seed.name,
          sourceTemplateId: templateId,
          ...(seed.sessionIntensity ? { sessionIntensity: seed.sessionIntensity } : {}),
          exercises: sixExercises(own.exercises, templateId, pool).map((ex, i) => ({
            ...structuredClone(ex),
            id: `b3r10-${templateId}-${i + 1}`,
          })),
        }
        return { ...d, isRest: false, focus: FOCUS_BY_KIND.pull, sessions: [restored, ...kept] }
      })
      return { ...p, days, rxRev: BLOCK3_RX_REV, updatedAt: new Date().toISOString() }
    }),
  }
}

/** Seed exercises whose place a focused skill stage may take (see skillSlots). */
const SKILL_SLOT_DEFAULTS = new Set([
  WALL_HSPU_NAME,
  CHINUP_WEIGHTED_NAME,
  WIPERS.name,
  'מתח מתפרץ גבוה (High Pull-ups)',
  PSEUDO_PLANCHE.name,
  'סקוואט בולגרי עם משקולות יד',
])

/**
 * The six exercises of a Block 3 workout. A row that stays is the user's own row,
 * untouched; an exercise new to this workout is copied from the block's other
 * workout when it was there (so its numbers move with it). New ids are fixed, so
 * every device builds the same plan.
 */
function sixExercises(list: Exercise[], templateId: string, pool: Exercise[]): Exercise[] {
  const key = (name: string) => canonicalName(resolveExerciseAlias(name))
  const seed = SEED_WORKOUT_TEMPLATES.find((t) => t.id === templateId)!.exercises
  const stages = list.filter((ex) => ex.skillStageId && !seed.some((s) => key(s.name) === key(ex.name)))
  return seed.map((ex, i) => {
    const own = list.find((e) => key(e.name) === key(ex.name))
    if (own) return own
    if (SKILL_SLOT_DEFAULTS.has(ex.name) && stages.length) return stages.shift()!
    const other = ex.fixedPrescription
      ? undefined
      : pool.find((e) => key(e.name) === key(ex.name) && !e.fixedPrescription && !e.skillStageId)
    return { ...structuredClone(other ?? ex), id: `b3r9-${templateId}-${i + 1}` }
  })
}

/** Rev 9, in place: each Block 3 workout gets its six exercises. */
function withSixExercises(state: WorkoutPlanState): WorkoutPlanState {
  const now = new Date().toISOString()
  const ids = new Set<string>(Object.values(BLOCK3_SEED_IDS))
  const templatePool = state.templates.filter((t) => ids.has(t.id)).flatMap((t) => t.exercises)
  return {
    ...state,
    programs: state.programs.map((p) => {
      if (p.id !== DEFAULT_ACTIVE_PROGRAM_ID) return p
      const pool = p.days.flatMap((d) => (d.sessions ?? []).flatMap((s) => s.exercises))
      return {
        ...p,
        rxRev: BLOCK3_RX_REV,
        updatedAt: now,
        days: p.days.map((d) => ({
          ...d,
          sessions: (d.sessions ?? []).map((s) => {
            const templateId =
              s.sourceTemplateId && ids.has(s.sourceTemplateId)
                ? s.sourceTemplateId
                : SEED_WORKOUT_TEMPLATES.find((t) => ids.has(t.id) && t.name === s.name.trim())?.id
            return templateId ? { ...s, exercises: sixExercises(s.exercises, templateId, pool) } : s
          }),
        })),
      }
    }),
    templates: state.templates.map((t) =>
      ids.has(t.id) ? { ...t, exercises: sixExercises(t.exercises, t.id, templatePool), updatedAt: now } : t,
    ),
  }
}

/** Rev 8, in place: order, ids and the user's own edits stay. Blocks 1-2 are marked as finished. */
function withNumberedBlock3(state: WorkoutPlanState): WorkoutPlanState {
  const now = new Date().toISOString()
  const seed = block3SeedExercises('pullB').find((e) => e.name === ARCHER_NAME)
  const swap = (list: Exercise[], isPullB: boolean): Exercise[] => {
    if (!isPullB || !seed || !list.some((e) => LSIT_PULLUP_RE.test(e.name))) return list
    const have = list.some((e) => e.name === ARCHER_NAME)
    return list.flatMap((e) =>
      !LSIT_PULLUP_RE.test(e.name) ? [e] : have ? [] : [{ ...structuredClone(seed), id: `${e.id}-archer` }],
    )
  }
  return {
    ...state,
    programs: state.programs.map((p) => {
      if (p.id === 'program-block-1' || p.id === 'program-block-2') {
        return p.archivedAt || p.id === state.activeProgramId ? p : { ...p, archivedAt: now, updatedAt: now }
      }
      if (p.id !== DEFAULT_ACTIVE_PROGRAM_ID) return p
      return {
        ...p,
        rxRev: BLOCK3_RX_REV,
        updatedAt: now,
        days: p.days.map((d) => ({
          ...d,
          focus: currentWorkoutName(d.focus ?? ''),
          sessions: (d.sessions ?? []).map((s) => ({
            ...s,
            name: currentWorkoutName(s.name),
            exercises: swap(s.exercises, s.sourceTemplateId === 'tpl-b3-pull-b' || s.name.trim() === 'משיכה B'),
          })),
        })),
      }
    }),
    templates: state.templates.map((t) =>
      t.id.startsWith('tpl-b3-')
        ? { ...t, name: currentWorkoutName(t.name), exercises: swap(t.exercises, t.id === 'tpl-b3-pull-b'), updatedAt: now }
        : t,
    ),
  }
}

/** Rename old exercise names in a list, in place (id, order, sets, saved weights kept). */
function renameExerciseList(list: Exercise[]): { list: Exercise[]; changed: boolean } {
  let changed = false
  const next = list.map((ex) => {
    if (!isRenamedExerciseName(ex.name)) return ex
    changed = true
    return { ...ex, name: resolveExerciseAlias(ex.name) }
  })
  return { list: changed ? next : list, changed }
}

/**
 * Non-destructive rename across every program day / session and every
 * library template. Exercise ids, order, defaultSets and stamps are untouched.
 */
export function renameExercisesInPlan<S extends WorkoutPlanState>(state: S): S {
  const now = new Date().toISOString()
  let changed = false
  const programs = state.programs.map((program) => {
    let touched = false
    const days = program.days.map((day) => {
      let dayTouched = false
      const sessions = (day.sessions ?? []).map((session) => {
        const res = renameExerciseList(session.exercises)
        if (!res.changed) return session
        dayTouched = true
        return { ...session, exercises: res.list }
      })
      const standalone = renameExerciseList(day.exercises ?? [])
      if (standalone.changed) dayTouched = true
      if (!dayTouched) return day
      touched = true
      return { ...day, sessions, exercises: standalone.list }
    })
    if (!touched) return program
    changed = true
    return { ...program, days, updatedAt: now }
  })
  const templates = state.templates.map((template) => {
    const res = renameExerciseList(template.exercises)
    if (!res.changed) return template
    changed = true
    return { ...template, exercises: res.list, updatedAt: now }
  })
  return changed ? { ...state, programs, templates } : state
}

function rebuildBlock3(state: WorkoutPlanState, program: WorkoutProgram): WorkoutPlanState {
  const all = program.days.flatMap((d) => [
    ...(d.sessions ?? []).flatMap((s) => s.exercises),
    ...(d.exercises ?? []),
  ])
  const used = new Set<string>()
  const days: WorkoutDay[] = WEEKDAYS.map((title, i) => {
    const item = BLOCK3_SEQUENCE[i]
    const old = program.days.find((d) => d.dayNumber === i + 1)
    const base = { id: old?.id ?? `day-${i + 1}`, dayNumber: i + 1, title, exercises: [] as Exercise[] }
    if (!item) return { ...base, focus: 'מנוחה', isRest: true, sessions: [] }
    const previous = all.filter((ex) => !used.has(ex.id))
    const session = seedSessionKeepingIds(item.templateId, previous)
    for (const ex of session.exercises) used.add(ex.id)
    return { ...base, focus: FOCUS_BY_KIND[item.kind], isRest: false, sessions: [session] }
  })
  const now = new Date().toISOString()
  const ids = new Set<string>(Object.values(BLOCK3_SEED_IDS))
  return {
    ...state,
    programs: state.programs.map((p) =>
      p.id === program.id ? { ...p, days, rxRev: BLOCK3_RX_REV, updatedAt: now } : p,
    ),
    templates: [
      ...state.templates.filter((t) => !ids.has(t.id)),
      ...structuredClone(SEED_WORKOUT_TEMPLATES)
        .filter((t) => ids.has(t.id))
        .map((t) => ({ ...t, updatedAt: now })),
    ],
  }
}

/** Official Block 3 exercises (seed values, used to re-stamp stale saved defaults). */
export function block3PrescribedExercises(): Exercise[] {
  const ids = new Set<string>(Object.values(BLOCK3_SEED_IDS))
  const byName = new Map<string, Exercise>()
  for (const ex of SEED_WORKOUT_TEMPLATES.filter((t) => ids.has(t.id)).flatMap((t) => t.exercises)) {
    if (!ex.fixedPrescription && !byName.has(ex.name)) byName.set(ex.name, ex)
  }
  return [...byName.values()]
}

/** Seed lineup of a Block 3 workout. */
export function block3SeedExercises(kind: keyof typeof BLOCK3_SEED_IDS): Exercise[] {
  return SEED_WORKOUT_TEMPLATES.find((t) => t.id === BLOCK3_SEED_IDS[kind])?.exercises ?? []
}
