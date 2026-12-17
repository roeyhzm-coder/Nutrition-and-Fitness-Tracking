/** Rest-day focus sessions every account starts with (the former mini-sessions). */

/** Sessions still carrying this stamp were never edited. */
export const FOCUS_SEED_AT = '1970-01-01T00:00:00.000Z'

export type FocusExercise = {
  id: string
  name: string
  sets: number
  repsOrDuration: string
  notes: string
}

/** As stored. `completedDates` is derived from the completion entries. */
export type StoredFocusSession = {
  id: string
  skillTrackId: string
  title: string
  enabled: boolean
  exercises: FocusExercise[]
  deleted?: boolean
  updatedAt: string
}

export const SEED_FOCUS_SESSIONS: readonly StoredFocusSession[] = [
  {
    id: 'focus-handstand',
    skillTrackId: 'sk-handstand',
    title: 'עמידת ידיים',
    enabled: true,
    exercises: [
      {
        id: 'focus-handstand-1',
        name: 'משיכות עקבים/בהונות מהקיר בעמידת ידיים (Heel & Toe Pulls)',
        sets: 1,
        repsOrDuration: "6-8 ניסיונות × 5-20 שנ'",
        notes: 'גב לקיר. מנתקים בעדינות את הרגליים ומחפשים איזון באצבעות.',
      },
      {
        id: 'focus-handstand-2',
        name: 'תרגול עלייה בבעיטה ליד הקיר (Kick-up Practice)',
        sets: 1,
        repsOrDuration: '10 ניסיונות',
        notes: 'בעיטה רכה, הקיר רק ביטחון.',
      },
    ],
    updatedAt: FOCUS_SEED_AT,
  },
  {
    id: 'focus-splits',
    skillTrackId: 'sk-splits',
    title: 'שפגאט רחב',
    enabled: true,
    exercises: [
      {
        id: 'focus-splits-1',
        name: 'מתיחת צפרדע + נדנודי מקרבים (Frog Stretch)',
        sets: 2,
        repsOrDuration: "10 נדנודים + 60 שנ' החזקה",
        notes: 'ברכיים רחבות, אגן נסוג לאחור בשליטה. בלי כאב בברך או במפשעה.',
      },
      {
        id: 'focus-splits-2',
        name: 'ישיבה בפישוק עם הטיה קדימה (Pancake)',
        sets: 3,
        repsOrDuration: "45 שניות + 10 שנ' כיווץ",
        notes: 'גב ארוך, ההטיה מהאגן ולא מהגב.',
      },
    ],
    updatedAt: FOCUS_SEED_AT,
  },
]
