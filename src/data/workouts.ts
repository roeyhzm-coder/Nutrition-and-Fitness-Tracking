import type {
  DaySession,
  Exercise,
  WorkoutDay,
  WorkoutProgram,
  WorkoutTemplate,
} from '../lib/types'
import { uid, WEEKDAYS } from '../lib/types'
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
 * Rev 5 (2026-12-10): "מתח באחיזה ניטרלית או רחבה (נפח מבוקר)" renamed to
 * "מתח בנים" in place — same id, order, sets and saved weights.
 */
/**
 * Rev 6 (2026-12-13): Pull Skill Slot default "מתח קשת (Archer Pull-ups)" →
 * "מתח בנות עם משקל" (weighted chin-ups), swapped in place. No other
 * exercise, saved weight or custom order is touched.
 */
export const B3_REV6_AT = '2026-12-13T00:00:00.000Z'
export const CHINUP_WEIGHTED_NAME = 'מתח בנות עם משקל'
const CHINUP_WEIGHTED_CUE = 'אחיזה תחתית (כפות ידיים אליך), סנטר מעל המוט בשליטה מלאה'
/** Archer pull-ups (never the supinated archer chin-up stage). */
const ARCHER_PULL_RE = /archer\s*pull|^מתח\s*["״]?קשת["״]?(?!\s*בסופינציה)/i

const NEUTRAL_VOLUME_NAME = 'מתח בנים'
const NEUTRAL_VOLUME_OLD_NAME = 'מתח באחיזה ניטרלית או רחבה (נפח מבוקר)'
const DUMBBELL_ROW_NAME = 'חתירה ביד אחת עם משקולת יד (Single-Arm Dumbbell Row)'
/** Names an older Pull 3 still holds for the two rev-4 exercises. */
const NEUTRAL_VOLUME_LEGACY_RE = /מתח באחיזה ניטרלית או רחבה/
const L_SIT_PULL_RE = /l-?sit\s*pull|מתח ב-?\s*l-?sit/i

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

const LATERAL_RAISES: SeedExercise = b3(
  {
    name: 'הרחקות לצדדים (Lateral Raises)',
    sets: 3,
    reps: '10-12',
    rest: '1 דקה',
    weight: '6-8 ק"ג',
    metric: 'reps',
  },
  repeatSet(3, 6, 10),
)

/** Block 3 (12 weeks): deload weeks 5 & 10, benchmark testing in week 12. */
const BLOCK_3_TEMPLATES: WorkoutTemplate[] = [
  {
    ...template('tpl-b3-pull', 'משיכה 3', [
      b3(
        {
          // Pull Skill Slot #1 (1 in, 1 out): focused pull track stage lands here
          // first so heavy chin-ups are hit completely fresh.
          name: CHINUP_WEIGHTED_NAME,
          sets: 3,
          reps: '4-6',
          rest: '2-3 דקות',
          weight: '20 ק"ג',
          metric: 'reps',
          effortTag: 'peak_strength',
          notes: CHINUP_WEIGHTED_CUE,
        },
        repeatSet(3, 20, 6),
        B3_REV6_AT,
      ),
      b3(
        {
          name: NEUTRAL_VOLUME_NAME,
          sets: 3,
          reps: '5-6',
          rest: '2-3 דקות',
          weight: '15 ק"ג',
          metric: 'reps',
          effortTag: 'controlled_volume',
          notes: 'שליטה מלאה ועצירה קצרה למעלה. נפח מבוקר — לא פירמידת 2RM.',
        },
        repeatSet(3, 15, 6),
        B3_REV4_AT,
      ),
      b3(
        {
          name: DUMBBELL_ROW_NAME,
          sets: 3,
          reps: '8-10 לכל יד',
          rest: '1.5-2 דקות',
          weight: '16 ק"ג',
          metric: 'reps',
          effortTag: 'controlled_volume',
          notes: 'משיכה צמודה למותן, עצירה קצרה בשיא הכיווץ',
        },
        repeatSet(3, 16, 8),
        B3_REV4_AT,
      ),
      b3(
        {
          name: 'תלייה אקטיבית בשכמות ביד אחת',
          sets: 3,
          reps: '15-20 שניות לכל יד',
          rest: '1-2 דקות',
          weight: BW,
          metric: 'seconds',
          notes: 'כשסוגרים 3x20 עוברים ל-3x25. שכמה אסופה למטה, Core מוחזק.',
        },
        repeatSet(3, null, 15),
      ),
      b3(
        {
          name: 'כפיפות פטיש / Zottman Curls עם משקולות יד',
          sets: 3,
          reps: '8-10',
          rest: '1-2 דקות',
          weight: '12 ק"ג',
          metric: 'reps',
          notes: 'עלייה באחיזת פטיש, סיבוב למעלה וירידה איטית באחיזה הפוכה (Zottman).',
        },
        repeatSet(3, 12, 8),
        B3_REV2_AT,
      ),
      b3(
        {
          name: 'וישרים על המוט (Hanging Windshield Wipers)',
          sets: 3,
          reps: '6-8',
          rest: '1-2 דקות',
          weight: BW,
          metric: 'reps',
          notes: 'רגליים ישרות או ברכיים כפופות בשליטה.',
        },
        repeatSet(3, null, 6),
        B3_REV2_AT,
      ),
    ]),
    sessionIntensity: 'heavy',
  },
  {
    ...template('tpl-b3-push', 'דחיפה ורגליים 3', [
      b3(
        {
          name: 'מקבילים כבד (פירמידה הפוכה)',
          sets: 3,
          reps: 'סט 1: 2 (25 ק"ג), סט 2: 4 (20 ק"ג), סט 3: 6 (15 ק"ג)',
          rest: '3-4 דקות',
          weight: '25 / 20 / 15 ק"ג',
          metric: 'reps',
          effortTag: 'peak_strength',
          notes: 'פירמידה הפוכה: 25×2, 20×4, 15×6. כתפיים מטה, טווח מלא.',
        },
        [
          [25, 2],
          [20, 4],
          [15, 6],
        ],
      ),
      b3(
        {
          name: 'סקוואט בולגרי עם משקולות יד',
          sets: 3,
          reps: '6-8 לכל רגל',
          rest: '2 דקות',
          weight: '8-10 ק"ג בכל יד',
          metric: 'reps',
          effortTag: 'peak_strength',
        },
        repeatSet(3, 8, 6),
      ),
      b3(
        {
          // Push Skill Slot (1 in, 1 out): the focused push track's stage takes this place.
          name: 'לחיצת כתפיים Pike ברגליים מוגבהות (Elevated Pike Push-ups)',
          sets: 3,
          reps: '5-8',
          rest: '2 דקות',
          weight: BW,
          metric: 'reps',
          effortTag: 'peak_strength',
          notes: 'סלוט סקיל דחיפה: כשמסלול דחיפה בפוקוס — השלב שלו נכנס כאן במקום.',
        },
        repeatSet(3, null, 5),
      ),
      b3(
        {
          name: 'שכיבות סמיכה פסאודו-פלאנש (Pseudo Planche Push-ups)',
          sets: 2,
          reps: '6-8',
          rest: '2 דקות',
          weight: BW,
          metric: 'reps',
          effortTag: 'peak_strength',
        },
        repeatSet(2, null, 6),
      ),
      b3(
        {
          name: 'שכיבות סמיכה מתפרצות בשיפוע שלילי (ניתוק מלא)',
          sets: 2,
          reps: '6-8',
          rest: '2 דקות',
          weight: BW,
          metric: 'reps',
          effortTag: 'explosive',
          notes: 'ניתוק מקסימלי וגובה, לא סיבולת. רגליים מוגבהות, מנוחה מלאה בין סטים.',
        },
        repeatSet(2, null, 6),
        B3_REV3_AT,
      ),
      b3(
        {
          name: 'דדליפט רומני ברגל אחת עם משקולת (Single-Leg RDL)',
          sets: 2,
          reps: '6-8 לכל רגל (2-3 סטים)',
          rest: '1-2 דקות',
          weight: '12 ק"ג',
          metric: 'reps',
          notes: 'רשום משקל כולל לסט בעקביות.',
        },
        repeatSet(2, 12, 6),
        B3_REV2_AT,
      ),
      LATERAL_RAISES,
    ]),
    sessionIntensity: 'heavy',
  },
  {
    ...template('tpl-b3-combo', 'משולב 3', [
      b3(
        {
          name: 'מתח מתפרץ גבוה (High Pull-ups)',
          sets: 3,
          reps: '3-4',
          rest: '2-3 דקות',
          weight: BW,
          metric: 'reps',
          effortTag: 'explosive',
          notes: 'משיכה מתפרצת לגובה בטן עליונה — הבסיס ל-Muscle-Up.',
        },
        repeatSet(3, null, 3),
      ),
      b3(
        {
          // Weighted chin-ups belong to the One-Arm Chin-Up track (Pull Skill Slot) only.
          name: 'מתח חזה מתפרץ בפרונציה (Chest To Bar)',
          sets: 3,
          reps: '4-5',
          rest: '2-3 דקות',
          weight: '7.5 ק"ג',
          metric: 'reps',
          effortTag: 'explosive',
          notes: 'עלייה מתפרצת עד נגיעת חזה בבר בכל חזרה — מקסימום מהירות וגובה.',
        },
        repeatSet(3, 7.5, 4),
        B3_REV2_AT,
      ),
      b3(
        {
          name: 'מקבילים עם משקל (טווח מלא)',
          sets: 3,
          reps: '6-8',
          rest: '2-3 דקות',
          weight: '10-12.5 ק"ג',
          metric: 'reps',
          effortTag: 'controlled_volume',
        },
        repeatSet(3, 10, 6),
      ),
      b3({
        name: 'לחיצת כתפיים בעמידה/ישיבה עם משקולות יד',
        sets: 3,
        reps: '6-8',
        rest: '2 דקות',
        weight: 'מתאים',
        metric: 'reps',
        effortTag: 'controlled_volume',
      }),
      b3(
        {
          name: 'פשיטת מרפקים בשכיבה על ספסל (Skull Crushers)',
          sets: 3,
          reps: '8-10',
          rest: '1-2 דקות',
          weight: '8-12 ק"ג',
          metric: 'reps',
          effortTag: 'controlled_volume',
        },
        repeatSet(3, 8, 8),
      ),
      {
        ...LATERAL_RAISES,
        effortTag: 'controlled_volume',
      },
    ]),
    sessionIntensity: 'controlled',
  },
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

/**
 * Block 3 4+1 schedule, Sunday → Saturday:
 * א׳ משיכה · ב׳ דחיפה · ג׳ משיכה · ד׳ מנוחה · ה׳ דחיפה · ו׳ משולב · ש׳ מנוחה
 */
const OFFICIAL_WEEK: DayKind[] = ['pull', 'push', 'pull', 'rest', 'push', 'combo', 'rest']

export function officialBlockForProgram(programId: string): OfficialBlock {
  if (programId === 'program-block-3') return 3
  return programId === 'program-block-2' ? 2 : 1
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

export const DEFAULT_WORKOUT_DAYS: WorkoutDay[] = weekDays(1)

export function createOfficialPrograms(): WorkoutProgram[] {
  const now = new Date().toISOString()
  return ([1, 2, 3] as const).map((block, i) => ({
    id: OFFICIAL_PROGRAM_IDS[i],
    name: `בלוק ${block}`,
    days: weekDays(block),
    updatedAt: now,
    planVersion: OFFICIAL_PLAN_VERSION,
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

/** True when official block programs or library templates are missing. */
export function isStalePlan(state: Omit<WorkoutPlanState, 'activeProgramId'>): boolean {
  const templateIds = new Set(state.templates.map((t) => t.id))
  return (
    state.programs.some(isObsoleteProgram) ||
    !OFFICIAL_PROGRAM_IDS.every((id) => state.programs.some((p) => p.id === id)) ||
    state.templates.some(isLegacyTemplate) ||
    !OFFICIAL_TEMPLATE_IDS.every((id) => templateIds.has(id))
  )
}

/** Fill missing official programs/templates without overwriting user edits. */
export function ensureOfficialPlan(state: WorkoutPlanState): WorkoutPlanState {
  const official = createOfficialPrograms()
  const keptPrograms = state.programs
    .filter((p) => !isObsoleteProgram(p))
    .map((p) => backfillProgramMedia([p])[0])
  const haveProgram = new Set(keptPrograms.map((p) => p.id))
  const programs = [
    ...official.filter((p) => !haveProgram.has(p.id)),
    ...keptPrograms,
  ]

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

/** Prefer Block 3 as the live training block. */
export function resolveActiveProgramId(state: WorkoutPlanState): string {
  if (state.programs.some((p) => p.id === DEFAULT_ACTIVE_PROGRAM_ID)) {
    return DEFAULT_ACTIVE_PROGRAM_ID
  }
  const named = state.programs.find((p) => p.name.trim() === DEFAULT_ACTIVE_BLOCK_NAME)
  if (named) return named.id
  if (state.programs.some((p) => p.id === state.activeProgramId)) {
    return state.activeProgramId
  }
  return state.programs[0]?.id ?? ''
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
export const BLOCK3_RX_REV = 6
/**
 * Programs already on this rev only get surgical in-place patches (rev 4+),
 * so the user's saved exercise order and skill-slot occupants are kept.
 */
const BLOCK3_FULL_REBUILD_BELOW = 3

const BLOCK3_SEED_IDS = { pull: 'tpl-b3-pull', push: 'tpl-b3-push', combo: 'tpl-b3-combo' } as const

function canonicalName(name: string): string {
  return name
    .normalize('NFKC')
    .toLocaleLowerCase('he')
    .replace(/["'״׳]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function sessionKind(name: string): Exclude<DayKind, 'rest'> | null {
  if (/משולב|combo|full/i.test(name)) return 'combo'
  if (/דחיפה|רגליים|push/i.test(name)) return 'push'
  if (/משיכה|pull/i.test(name)) return 'pull'
  return null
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
 * Official Block 3 4+1 week: Sun Pull 3 · Mon Push 3 · Tue Pull 3 · Wed rest ·
 * Thu Push 3 · Fri Combined 3 · Sat rest. All three workouts get the Block 3
 * seed prescription (exercise ids reused by name, so history links survive);
 * the skill-slot reconciler then puts the focused stages back in their slots.
 * Library templates tpl-b3-* are refreshed too. Idempotent per `rxRev`.
 */
export function applyBlock3Prescription(state: WorkoutPlanState): WorkoutPlanState & { changed: boolean } {
  const program = state.programs.find((p) => p.id === DEFAULT_ACTIVE_PROGRAM_ID)
  const rev = program?.rxRev ?? 0
  if (!program || rev >= BLOCK3_RX_REV) return { ...state, changed: false }
  const base =
    rev < BLOCK3_FULL_REBUILD_BELOW
      ? rebuildBlock3(state, program)
      : rev < 4
        ? patchBlock3Rev4(state, program)
        : { ...state, changed: false }
  // Rev 5: in-place renames only (never touches values or order).
  // Rev 6: Archer Pull-ups → weighted chin-ups, in place (Pull sessions only).
  const renamed = renameExercisesInPlan(rev < 6 ? patchBlock3Rev6(base, program.id) : base)
  const programs = renamed.programs.map((p) =>
    p.id === program.id && (p.rxRev ?? 0) < BLOCK3_RX_REV
      ? { ...p, rxRev: BLOCK3_RX_REV, updatedAt: new Date().toISOString() }
      : p,
  )
  return { ...renamed, programs, changed: true }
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

function pullSeedExercise(name: string): Exercise {
  const ex = block3SeedExercises('pull').find((e) => e.name === name)
  if (!ex) throw new Error(`Missing Block 3 pull seed exercise: ${name}`)
  return ex
}

/** Seed exercise in the slot of `prev`: keeps its id, skill link and a user-edited note. */
function rev4Exercise(seed: Exercise, prev: Exercise, keepNote: boolean): Exercise {
  const fresh: Exercise = { ...structuredClone(seed), id: prev.id }
  if (prev.skillStageId) fresh.skillStageId = prev.skillStageId
  if (keepNote && prev.notesUpdatedAt) {
    fresh.notes = prev.notes
    fresh.notesUpdatedAt = prev.notesUpdatedAt
  }
  return fresh
}

/**
 * Rev 4 on a Pull list, in place (order untouched): L-Sit Pull-ups →
 * Single-Arm Dumbbell Row, neutral/wide pull-ups → 3 × 15 ק"ג × 6.
 */
export function patchPullListRev4(list: Exercise[]): { list: Exercise[]; changed: boolean } {
  const row = pullSeedExercise(DUMBBELL_ROW_NAME)
  const neutral = pullSeedExercise(NEUTRAL_VOLUME_NAME)
  const rowKey = canonicalName(DUMBBELL_ROW_NAME)
  let rowPlaced = list.some((e) => canonicalName(e.name) === rowKey)
  let changed = false
  const next = list.flatMap((ex): Exercise[] => {
    if (L_SIT_PULL_RE.test(ex.name)) {
      changed = true
      if (rowPlaced) return []
      rowPlaced = true
      return [rev4Exercise(row, ex, false)]
    }
    if (NEUTRAL_VOLUME_LEGACY_RE.test(ex.name)) {
      changed = true
      return [rev4Exercise(neutral, ex, canonicalName(ex.name) === canonicalName(NEUTRAL_VOLUME_OLD_NAME))]
    }
    return [ex]
  })
  return { list: changed ? next : list, changed }
}

/**
 * Rev 6 on a Pull list, in place: the Archer Pull-ups row becomes the weighted
 * chin-up seed (same id, same index). Every other row — מתח בנים with its
 * saved 25 / 20 / 15, the dumbbell row, any custom order — is returned as is.
 * A list that already holds the chin-up just drops the Archer row.
 */
export function patchPullListRev6(list: Exercise[]): { list: Exercise[]; changed: boolean } {
  if (!list.some((ex) => ARCHER_PULL_RE.test(ex.name.trim()))) return { list, changed: false }
  const chin = pullSeedExercise(CHINUP_WEIGHTED_NAME)
  const chinKey = canonicalName(CHINUP_WEIGHTED_NAME)
  let placed = list.some((e) => canonicalName(e.name) === chinKey)
  const next = list.flatMap((ex): Exercise[] => {
    if (!ARCHER_PULL_RE.test(ex.name.trim())) return [ex]
    if (placed) return []
    placed = true
    return [rev4Exercise(chin, ex, false)]
  })
  return { list: next, changed: true }
}

function patchBlock3Rev6<S extends WorkoutPlanState>(state: S, programId: string): S {
  const now = new Date().toISOString()
  let changed = false
  const programs = state.programs.map((p) => {
    if (p.id !== programId) return p
    let touched = false
    const days = p.days.map((day) => {
      let dayTouched = false
      const sessions = (day.sessions ?? []).map((s) => {
        const isPull = s.sourceTemplateId === BLOCK3_SEED_IDS.pull || sessionKind(s.name) === 'pull'
        if (!isPull) return s
        const patched = patchPullListRev6(s.exercises)
        if (!patched.changed) return s
        dayTouched = true
        return { ...s, exercises: patched.list }
      })
      if (!dayTouched) return day
      touched = true
      return { ...day, sessions }
    })
    if (!touched) return p
    changed = true
    return { ...p, days, updatedAt: now }
  })
  const templates = state.templates.map((t) => {
    if (t.id !== BLOCK3_SEED_IDS.pull) return t
    const patched = patchPullListRev6(t.exercises)
    if (!patched.changed) return t
    changed = true
    return { ...t, exercises: patched.list, updatedAt: now }
  })
  return changed ? { ...state, programs, templates } : state
}

function patchBlock3Rev4(
  state: WorkoutPlanState,
  program: WorkoutProgram,
): WorkoutPlanState & { changed: boolean } {
  const now = new Date().toISOString()
  const days = program.days.map((day) => {
    let touched = false
    const sessions = (day.sessions ?? []).map((s) => {
      const isPull = s.sourceTemplateId === BLOCK3_SEED_IDS.pull || sessionKind(s.name) === 'pull'
      if (!isPull) return s
      const patched = patchPullListRev4(s.exercises)
      if (!patched.changed) return s
      touched = true
      return { ...s, exercises: patched.list }
    })
    return touched ? { ...day, sessions } : day
  })
  const programs = state.programs.map((p) =>
    p.id === program.id ? { ...p, days, rxRev: BLOCK3_RX_REV, updatedAt: now } : p,
  )
  const templates = state.templates.map((t) => {
    if (t.id !== BLOCK3_SEED_IDS.pull) return t
    const patched = patchPullListRev4(t.exercises)
    return patched.changed ? { ...t, exercises: patched.list, updatedAt: now } : t
  })
  return { ...state, programs, templates, changed: true }
}

function rebuildBlock3(
  state: WorkoutPlanState,
  program: WorkoutProgram,
): WorkoutPlanState & { changed: boolean } {
  const sessions = program.days.flatMap((d) => d.sessions ?? [])
  const all = program.days.flatMap((d) => [...(d.sessions ?? []).flatMap((s) => s.exercises), ...(d.exercises ?? [])])
  const previousOf = (kind: Exclude<DayKind, 'rest'>) =>
    sessions.filter((s) => sessionKind(s.name) === kind).flatMap((s) => s.exercises)
  // Rev 2: Combined 3 is rebuilt from the seed too (no duplicate weighted chin-up).
  const combo: DaySession = seedSessionKeepingIds(
    BLOCK3_SEED_IDS.combo,
    previousOf('combo').length ? previousOf('combo') : all,
  )

  const days: WorkoutDay[] = OFFICIAL_WEEK.map((kind, i) => {
    const dayNumber = i + 1
    const old = program.days.find((d) => d.dayNumber === dayNumber)
    const base = {
      id: old?.id ?? `day-${dayNumber}`,
      dayNumber,
      title: WEEKDAYS[i],
      exercises: [] as Exercise[],
    }
    if (kind === 'rest') return { ...base, focus: 'מנוחה', isRest: true, sessions: [] }
    const session =
      kind === 'combo'
        ? { ...combo, id: uid(), exercises: combo.exercises.map((ex) => ({ ...ex })) }
        : seedSessionKeepingIds(BLOCK3_SEED_IDS[kind], previousOf(kind))
    return { ...base, focus: FOCUS_BY_KIND[kind], isRest: false, sessions: [session] }
  })

  const now = new Date().toISOString()
  const programs = state.programs.map((p) =>
    p.id === program.id ? { ...p, days, rxRev: BLOCK3_RX_REV, updatedAt: now } : p,
  )
  const templates = state.templates.map((t) => {
    if (t.id !== BLOCK3_SEED_IDS.pull && t.id !== BLOCK3_SEED_IDS.push && t.id !== BLOCK3_SEED_IDS.combo) return t
    const seed = SEED_WORKOUT_TEMPLATES.find((s) => s.id === t.id)
    return seed ? { ...structuredClone(seed), name: seed.name, updatedAt: now } : t
  })
  return { ...state, programs, templates, changed: true }
}

/** Official Block 3 exercises (seed values, used to re-stamp stale saved defaults). */
export function block3PrescribedExercises(): Exercise[] {
  const ids = new Set<string>(Object.values(BLOCK3_SEED_IDS))
  return SEED_WORKOUT_TEMPLATES.filter((t) => ids.has(t.id)).flatMap((t) => t.exercises)
}

/** Seed lineup of a Block 3 workout (pull / push / combo). */
export function block3SeedExercises(kind: 'pull' | 'push' | 'combo'): Exercise[] {
  return SEED_WORKOUT_TEMPLATES.find((t) => t.id === BLOCK3_SEED_IDS[kind])?.exercises ?? []
}
