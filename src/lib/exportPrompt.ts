import type {
  ActivityLog,
  Exercise,
  FocusTrack,
  FoodLogEntry,
  GoalSettings,
  Intensity,
  LifestyleLogs,
  MacroTargets,
  Phase,
  PhaseHistoryEntry,
  Recipe,
  Routine,
  SavedMeal,
  SetLog,
  UserProfile,
  WeightEntry,
  WorkoutDay,
  WorkoutLog,
  WorkoutTemplate,
} from './types'
import {
  ACTIVITY_LEVEL_LABELS,
  calcBmi,
  DEFAULT_PHASE_NAME,
  DEFAULT_WEEKLY_WORKOUTS,
  localDateKey,
  PHASE_LABELS,
  ROUTINE_TIME_LABELS,
  SEX_LABELS,
  WORK_STYLE_LABELS,
} from './types'
import { DEFAULT_ACTIVE_BLOCK_NAME } from '../data/workouts'
import { logBlockNumber } from './blocks'
import { deriveBlockNumber } from './workoutHistory'
import { EFFORT_EXPORT_LABEL, getExerciseEffortMeta } from './effortTags'
import { computeWeightTrend, sevenDayAverage, weightDecisionRule } from './weightAnalytics'
import type { BodyMeasurement } from './bodyMeasurements'
import { extractBodyMeasurementsHistory } from './bodyMeasurements'
import {
  buildRelativeWeeklyConsistency,
  startOfCalendarWeek,
  type ConsistencyDayMarks,
  type ConsistencyWeekNotes,
  type WeekStartDay,
} from './weeklyConsistency'
import { workoutPerformedOn } from './caloriesBurned'
import type { MorningRoutineState } from './morningRoutine'
import { formatAiReviewSchedule, formatMorningRoutineSection } from './morningExport'
import type { SkillTreeState } from './skillTree'
import { formatSkillTreeSection } from './skillTreeExport'
import {
  formatBodyLogSection,
  measuresByBlock,
  type BlockPeriod,
  formatDatedFat,
  latestBodyStats,
  type BodyLogEntry,
} from './bodyLog'
import {
  buildBenchmarkCandidates,
  formatBlockBenchmarkSection,
  HEAVY_HANDLES_ADVICE,
  reachedHeaviestHandles,
} from './blockCycle'
import { focusSkillItems } from './skillWorkout'
import { buildStrengthRowsFromLogs, formatStrengthDelta } from './blockStrength'
import { ANTAGONIST_CUES } from './antagonistPosing'
import {
  CYCLE_MIN_WEIGH_INS,
  PACE_TOLERANCE_KG,
  cyclePace,
  cycleProgress,
  type CyclePace,
  formatHabitsSection,
  livePhotos,
  PLAN_MILESTONE,
  planProgress,
  PLAN_POINTS,
  type CoachState,
} from './coach'
import { formatDeloadSection } from './deloadSchedule'
import { LOW_ENERGY_RULE } from './sequenceRules'
import { formatFocusSessionsSection, restDayFocusSessions } from './focusSessions'
import {
  dayWorkoutName,
  MAX_TRAINING_STREAK,
  planForDate,
  sequenceDays,
  sequenceLine,
} from './trainingSequence'
import {
  buildFoodCatalog,
  normalizeSearch,
  type CatalogFood,
} from './foodCatalog'

function average(nums: number[]) {
  if (nums.length === 0) return 0
  return nums.reduce((a, b) => a + b, 0) / nums.length
}

const NA = 'לא צוין'

const RECENT_WORKOUT_DAYS = 14

/** Permanent program context: who built Blocks 1–2 and how every new block must build on them. */
export const COACH_LINEAGE_SECTION = `## רקע מתודולוגי והשראה מבלוקים 1–2 (Coach Lineage)
**רקע מתודולוגי והשראה מבלוקים 1–2:** את בלוק 1 ובלוק 2 בנה עבורי אלוף הארץ במתח עם משקל ומומחה לקליסטניקס. בכל ניתוח, עדכון או בנייה של בלוק חדש, יש לשאוב תמיד השראה מהמבנה והמתודולוגיה של בלוקים 1 ו-2 (שילוב כוח משוקלל בפירמידה הפוכה, עבודה מתפרצת, החזקות איזומטריות וסקילים), ובמקביל לקדם, לשנות וריאציות ולהתאים את העומסים והתרגילים באופן אקטיבי לפי המשקלים ומבדקי הכוח העדכניים שלי בפועל.`

/** Workouts change only between blocks; the user's wording. */
const BLOCK_POLICY =
  'לא להציע להחליף אימון שלם באמצע בלוק. החלפת תרגיל בודד רק כשיש סיבה ברורה (כאב, ציוד, תקיעות ממושכת). השינויים הגדולים נעשים בבניית הבלוק הבא.'

/** "71.0 ➔ 73.6 / 76.0 ק"ג": start, 7-day average now, target. */
function cycleWeights({ coach, weightLogs }: AiExportInput): string {
  const { startWeightKg, targetWeightKg } = coach.cycle
  const now = cycleProgress(coach.cycle, sevenDayAverage(weightLogs, localDateKey())).current
  return `${startWeightKg.toFixed(1)} ➔ ${now?.toFixed(1) ?? '?'} / ${targetWeightKg.toFixed(1)} ק"ג`
}

/** The stair-step method around the cycle that runs now. */
function cycleDirective(input: AiExportInput): string {
  const { cycle } = input.coach
  const target = `${cycle.targetWeightKg.toFixed(1)} ק"ג`
  const until = `תאריך היעד הקבוע הוא ${cycle.targetEndDate}`
  const now =
    input.phase === 'bulk'
      ? `המחזור הנוכחי הוא עלייה איטית, ${cycle.startWeightKg.toFixed(1)} ➔ ${target}. ${until}, והוא מסתיים כשממוצע 7 הימים מגיע ל-${target}. אחריו חיטוב קצר של 4–6 שבועות (ירידה של 2–2.5 ק"ג), ואז עלייה איטית חדשה, מדרגה אחת גבוה יותר`
      : input.phase === 'cut'
        ? `המחזור הנוכחי הוא חיטוב קצר, ${cycle.startWeightKg.toFixed(1)} ➔ ${target}. ${until}, והוא מסתיים כשממוצע 7 הימים מגיע ל-${target}. אחריו עלייה איטית חדשה, מדרגה אחת גבוה יותר`
        : `המחזור הנוכחי הוא תחזוקה. ${until}. אחריו עלייה איטית חדשה`
  return `שיטת המדרגות, לפי ממוצע משקל של 7 ימים בלבד. ${now}, וכך עד אבן הדרך ב-2028 והיעד הסופי ב-2030. היקפי מותן וכתפיים הם רקע חודשי ליחס הגוף, ואחוז השומן הוא רקע בלבד. אף אחד מהם אינו תנאי סיום.`
}

function calibrationDirective(input: AiExportInput): string {
  const { coach, macroTargets } = input
  return `## הנחיית כיול ל-AI
1. "הגדרת היעד" שבראש המסמך היא מקור האמת. אם נתון אחר סותר אותה, היא קובעת. שתי המטרות, הגוף והתנועה, חשובות באותה מידה.
2. ${cycleDirective(input)} אל תציע יעד משקל או לוח זמנים אחרים מאלה שבהגדרת היעד.
3. אין ספירת קלוריות. התאמת תזונה נעשית רק לפי מגמת המשקל: ${weightDecisionRule(coach.cycle)} חלבון נשאר ${fmtNum(macroTargets.protein)} ג׳. אל תמליץ על שינוי אחרי שבוע חריג אחד.
4. בניתוח או בבנייה של בלוק, שמור על שיטת המאמן (פירמידה הפוכה, עבודה מתפרצת, החזקות איזומטריות וסקילים) ועל הסדר סקיל ← כוח ← היפרטרופיה. עומס של תרגיל קיים לעולם לא יורד מתחת לשיא שבטבלת ההתקדמות. הסט העליון האחרון יכול להיות נמוך מהשיא, וזה לא השיא.
5. סקילים: לכל היותר 2 מסלולים בפוקוס, והמשתמש בוחר אותם. המסלולים האחרים בתור. אל תוסיף עותק שני של תרגיל שכבר קיים באימון או בשגרה. החלפה היא רק בין תרגילים שונים.
6. התוכנית היא רצף של אימונים ולא ימי שבוע. אל תשבץ אימונים לימים קבועים. האימון המשולב מבוקר (RIR 1-2, עצימות מבוקרת): המשקלים הקלים בו מכוונים ואינם נסיגה, ואין להעמיס בו משקלי שיא.
7. שבוע מוצלח הוא יעד הבסיס, ו-${coach.cycle.weeklyBonusTarget} אימונים הם בונוס. אימוני פוקוס לימי מנוחה אינם נספרים ביעד. שבוע בתהליך אינו שבוע שהוחמץ.
8. הדילואד קבוע מראש לפי שבועות הבלוק (בסעיף "דילואד ומבחנים"). אל תציע להזיז אותו. התייחס לכאבי המפרקים שדווחו לפני שאתה מעלה עומס.
9. לכל תרגיל חדש ציין איור איש-מקל מתאים (Stickman SVG) ופוזינג נגדי קצר בין הסטים: דחיפה ("${ANTAGONIST_CUES.push}"), משיכה ("${ANTAGONIST_CUES.pull}"), יד קדמית ("${ANTAGONIST_CUES.biceps}"), יד אחורית ("${ANTAGONIST_CUES.triceps.replace(/"/g, "'")}"). לרגליים, ליבה, תליות והרחקות לצדדים אין פוזינג (null). בחר רק תרגילים שאפשריים בציוד שברשימה.
10. ${BLOCK_POLICY}
11. התעלם תמיד ממשך האימון (דקות) — הטיימר נשאר לעיתים פתוח ברקע ואין לו משמעות.`
}

function fmtNum(value: number | null | undefined, digits = 0) {
  if (value == null || !Number.isFinite(value)) return NA
  return digits ? value.toFixed(digits) : String(Math.round(value))
}

function fmtSigned(value: number | null | undefined, digits = 2) {
  if (value == null || !Number.isFinite(value)) return NA
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(digits)}`
}

function fmtMinutes(total: number) {
  if (total <= 0) return ''
  const h = Math.floor(total / 60)
  const m = Math.round(total % 60)
  if (!h) return `${m} דק׳`
  return m ? `${h} ש׳ ${m} דק׳` : `${h} ש׳`
}

type SportSummary = {
  name: string
  sessions: number
  totalMin: number
  intensities: Record<Intensity, number>
  notes: string[]
}

/** Groups any logged sport by name — new sports appear without code changes. */
export function aggregateActivities(logs: ActivityLog[]): SportSummary[] {
  const map = new Map<string, SportSummary>()
  for (const log of logs) {
    const name = log.sport.trim()
    if (!name) continue
    const key = name.toLocaleLowerCase('he')
    const curr = map.get(key) ?? {
      name,
      sessions: 0,
      totalMin: 0,
      intensities: { low: 0, moderate: 0, high: 0 },
      notes: [],
    }
    curr.sessions += 1
    curr.totalMin += Math.max(0, log.durationMin || 0)
    if (log.intensity) curr.intensities[log.intensity] += 1
    const note = log.notes?.trim()
    if (note) curr.notes.push(note)
    map.set(key, curr)
  }
  return [...map.values()].sort(
    (a, b) => b.sessions - a.sessions || b.totalMin - a.totalMin,
  )
}

function formatActivitiesSummary(summaries: SportSummary[]) {
  if (summaries.length === 0) return NA
  return summaries
    .map((s) => {
      const mins = fmtMinutes(s.totalMin)
      return mins ? `${s.name} ×${s.sessions} (${mins})` : `${s.name} ×${s.sessions}`
    })
    .join(' · ')
}

function sessionRoleLabel(sessionName: string, intensity?: string | null) {
  if (/משולב|combo/i.test(sessionName) || intensity === 'controlled') {
    return `${sessionName} (עצימות מבוקרת — מתפרץ + נפח)`
  }
  if (/משיכה|דחיפה|pull|push/i.test(sessionName) || intensity === 'heavy') {
    return `${sessionName} (כוח שיא)`
  }
  return sessionName
}

function startOfDay(date = new Date()) {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

function addDays(date: Date, days: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function isInLastDays(iso: string, days: number, today = startOfDay()) {
  const start = addDays(today, -(days - 1))
  const date = startOfDay(new Date(iso))
  return date >= start && date <= today
}

export type WeeklyCountRow = {
  week: number
  start: string
  end: string
  completed: number
  target: number
  inProgress: boolean
  note: string | null
}

/** Every relative week of the phase with its completed / target workouts (same as the tracker). */
export function buildWeeklyCountRows(input: {
  setLogs: SetLog[]
  phaseStart: string
  target: number
  dayMarks: ConsistencyDayMarks
  weekNotes: ConsistencyWeekNotes
  weekStartsOn: WeekStartDay
}): WeeklyCountRow[] {
  return buildRelativeWeeklyConsistency(input.setLogs, input.phaseStart, {
    weeksBack: 'all',
    target: input.target,
    dayMarks: input.dayMarks,
    weekStartsOn: input.weekStartsOn,
    weekNotes: input.weekNotes,
  })
    .sort((a, b) => a.weekNumber - b.weekNumber)
    .map((week) => ({
      week: week.weekNumber,
      start: localDateKey(week.start),
      end: localDateKey(week.end),
      completed: week.completed,
      target: week.target,
      inProgress: week.inProgress,
      note: week.note?.trim() || null,
    }))
}

function prescription(
  ex: WorkoutDay['exercises'][number],
  session?: WorkoutDay['sessions'][number],
): string {
  const sets = ex.defaultSets?.length
    ? ex.defaultSets
        .map((s) => `${s.weightKg != null && s.weightKg > 0 ? `${s.weightKg}ק״ג` : 'מ״ג'}×${s.reps ?? '?'}`)
        .join(' / ')
    : ''
  const effort = getExerciseEffortMeta(ex, session)
  const effortTag = effort ? `[${EFFORT_EXPORT_LABEL[effort.tag]}]` : ''
  return [
    `${ex.sets === 1 ? 'סט אחד' : `${ex.sets} סטים`} × ${ex.reps.trim() || '?'}`,
    sets ? `סטים: ${sets}` : ex.weight?.trim() ? `משקל: ${ex.weight.trim()}` : '',
    ex.rest?.trim() ? `מנוחה ${ex.rest.trim()}` : '',
    ex.progression?.trim() ? `התקדמות: ${ex.progression.trim()}` : '',
    effortTag,
  ]
    .filter(Boolean)
    .join(' · ')
}

function summarizeSets(
  sets: Array<{ weightKg?: number | null; reps?: number | null; done?: boolean }>,
) {
  const done = sets.filter((set) => set.done !== false)
  if (!done.length) return ''
  const tokens = done.map((set) => `${set.weightKg ?? 0}×${set.reps ?? 0}`)
  const first = tokens[0]
  if (first && tokens.every((token) => token === first)) {
    return tokens.length > 1 ? `${first}×${tokens.length}` : first
  }
  return tokens.join('/')
}

function formatRecentWorkouts(logs: WorkoutLog[]): string {
  const today = startOfDay()
  return logs
    .filter((log) => isInLastDays(workoutPerformedOn(log), RECENT_WORKOUT_DAYS, today))
    .sort((a, b) => workoutPerformedOn(a).localeCompare(workoutPerformedOn(b)))
    .map((log) => {
      const exercises = (log.exercises ?? [])
        .map((ex) => {
          const sets = summarizeSets(ex.sets ?? [])
          return sets ? `${ex.name} ${sets}` : ex.name
        })
        .filter(Boolean)
        .join('; ')
      return `- ${workoutPerformedOn(log)} · ${log.workoutName.trim() || 'אימון'}${exercises ? `: ${exercises}` : ''}`
    })
    .join('\n')
}

function findCatalogMatch(
  name: string,
  catalog: CatalogFood[],
): CatalogFood | null {
  const q = normalizeSearch(name)
  if (!q) return null
  const exact = catalog.find((item) => normalizeSearch(item.name) === q)
  if (exact) return exact
  const alias = catalog.find((item) =>
    item.aliases.some((aliasName) => normalizeSearch(aliasName) === q),
  )
  if (alias) return alias
  return (
    catalog.find((item) => {
      const itemName = normalizeSearch(item.name)
      return itemName.startsWith(q) || q.startsWith(itemName)
    }) ?? null
  )
}

function gramsFromMacros(entry: FoodLogEntry, match: CatalogFood | null) {
  const per100 = match?.per100g.calories ?? 0
  if (per100 > 0 && entry.calories > 0) {
    return Math.round((entry.calories / per100) * 1000) / 10
  }
  return null
}

export type ResolvedFoodServing = {
  grams: number | null
  servings: number | null
  label: string
}

/** Resolve serving-based leftovers (grams<=1) to catalog grams / unit label. */
export function resolveFoodLogServing(
  entry: FoodLogEntry,
  meals: SavedMeal[] = [],
  recipes: Recipe[] = [],
): ResolvedFoodServing {
  const catalog = buildFoodCatalog(recipes, meals)
  const match = findCatalogMatch(entry.name, catalog)
  const servingGrams = match?.servingGrams && match.servingGrams > 0
    ? match.servingGrams
    : null
  const inferred = gramsFromMacros(entry, match)
  const unit = match?.servingLabel?.trim() || 'מנה'

  if (entry.grams > 1) {
    const grams = entry.grams
    const servings =
      servingGrams != null ? Math.round((grams / servingGrams) * 100) / 100 : null
    if (servings != null && servings > 0 && Math.abs(servings - 1) < 0.05) {
      return { grams, servings: 1, label: `1 ${unit} (${fmtNum(grams, grams % 1 ? 1 : 0)}ג׳)` }
    }
    if (servings != null && servings > 0 && servings <= 4) {
      return {
        grams,
        servings,
        label: `${fmtNum(servings, servings % 1 ? 1 : 0)} ${unit} (${fmtNum(grams, grams % 1 ? 1 : 0)}ג׳)`,
      }
    }
    return {
      grams,
      servings,
      label: `${fmtNum(grams, grams % 1 ? 1 : 0)}ג׳`,
    }
  }

  const servings = entry.grams > 0 ? entry.grams : 1
  const grams =
    inferred && inferred > 1
      ? inferred
      : servingGrams != null
        ? Math.round(servingGrams * servings * 10) / 10
        : null
  if (grams != null && grams > 1) {
    return {
      grams,
      servings,
      label: `${fmtNum(servings, servings % 1 ? 1 : 0)} ${unit} (${fmtNum(grams, grams % 1 ? 1 : 0)}ג׳)`,
    }
  }
  return {
    grams: null,
    servings,
    label: `${fmtNum(servings, servings % 1 ? 1 : 0)} ${unit}`,
  }
}

/** Prefer logged grams; resolve 1-serving leftovers from the catalog. */
export function resolveFoodLogGrams(
  entry: FoodLogEntry,
  meals: SavedMeal[] = [],
  recipes: Recipe[] = [],
): number {
  const resolved = resolveFoodLogServing(entry, meals, recipes)
  if (resolved.grams != null && resolved.grams > 1) return resolved.grams
  return entry.grams
}

function formatFoodLogs(
  logs: FoodLogEntry[],
  meals: SavedMeal[],
  recipes: Recipe[],
): string {
  const today = startOfDay()
  const recent = [...logs]
    .filter((log) => isInLastDays(log.loggedAt, RECENT_WORKOUT_DAYS, today))
    .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
  if (!recent.length) return ''
  return recent
    .map((log) => {
      const serving = resolveFoodLogServing(log, meals, recipes)
      const date = log.loggedAt.slice(0, 10)
      return `- ${date} · ${log.name} · ${serving.label} · ${fmtNum(log.calories)} קק״ל · ח ${fmtNum(log.protein, 1)} · פ ${fmtNum(log.carbs, 1)} · ש ${fmtNum(log.fats, 1)}`
    })
    .join('\n')
}

function formatRoutinesDump(routines: Routine[]): string {
  if (!routines.length) return ''
  return routines
    .map((r) => {
      const window =
        r.timeframe === 'period' && r.endsOn
          ? `${r.startsOn} עד ${r.endsOn} (${r.durationDays ?? '?'} ימים)`
          : 'לתמיד'
      const archived = r.archivedAt ? ` · בארכיון מ-${r.archivedAt.slice(0, 10)}` : ''
      return `- ${r.title}: יעד ${r.weeklyTargetDays}/שבוע · ${r.targetMinutes} דק׳ · ${ROUTINE_TIME_LABELS[r.timeOfDay]} · ${window} · בוצעו ${r.completedDates.length} ימים${archived}`
    })
    .join('\n')
}

function formatFocusTracksDump(tracks: FocusTrack[]): string {
  if (!tracks.length) return ''
  return tracks
    .map((t) => {
      const window =
        t.timeframe === 'period' && t.endsOn
          ? `${t.startsOn} עד ${t.endsOn} (${t.durationMonths ?? '?'} חודשים)`
          : 'לתמיד'
      const archived = t.archivedAt ? ` · בארכיון מ-${t.archivedAt.slice(0, 10)}` : ''
      return `- ${t.name}: יעד ${t.weeklyTargetDays}/שבוע · ${t.estimatedCalories} קק״ל · ${window} · בוצעו ${t.completedDates.length} ימים${archived}`
    })
    .join('\n')
}

type DailyMacros = {
  calories: number
  protein: number
  carbs: number
  fats: number
}

function isValidFoodEntry(entry: FoodLogEntry) {
  return (
    entry.name.trim().length > 0 &&
    (entry.calories > 0 || entry.protein > 0 || entry.carbs > 0 || entry.fats > 0)
  )
}

function macrosByDay(logs: FoodLogEntry[]): Map<string, DailyMacros> {
  const map = new Map<string, DailyMacros>()
  for (const food of logs) {
    if (!isValidFoodEntry(food)) continue
    const day = food.loggedAt.slice(0, 10)
    const curr = map.get(day) ?? {
      calories: 0,
      protein: 0,
      carbs: 0,
      fats: 0,
    }
    curr.calories += food.calories
    curr.protein += food.protein
    curr.carbs += food.carbs
    curr.fats += food.fats
    map.set(day, curr)
  }
  return map
}

function rollingWeightAverage(logs: WeightEntry[], days: number): number | null {
  const window = logs.filter(
    (log) => log.weightKg > 0 && isInLastDays(log.loggedAt, days),
  )
  if (!window.length) return null
  return average(window.map((log) => log.weightKg))
}

function rollingMacroAverage(
  byDay: Map<string, DailyMacros>,
  days: number,
  minCalories = 0,
): (DailyMacros & { loggedDays: number }) | null {
  const today = startOfDay()
  const values: DailyMacros[] = []
  for (const [date, macros] of byDay) {
    if (!isInLastDays(date, days, today)) continue
    if (macros.calories < minCalories) continue
    values.push(macros)
  }
  if (!values.length) return null
  return {
    calories: average(values.map((row) => row.calories)),
    protein: average(values.map((row) => row.protein)),
    carbs: average(values.map((row) => row.carbs)),
    fats: average(values.map((row) => row.fats)),
    loggedDays: values.length,
  }
}

function formatMacroAverage(
  label: string,
  avg: (DailyMacros & { loggedDays: number }) | null,
) {
  if (!avg) return ''
  return `- ${label}: ${fmtNum(avg.calories)} קק״ל | חלבון: ${fmtNum(avg.protein, 1)}ג׳ | שומן: ${fmtNum(avg.fats, 1)}ג׳ | פחמימות: ${fmtNum(avg.carbs, 1)}ג׳ (${avg.loggedDays} ימים)`
}

function joinSections(parts: Array<string | ''>) {
  return parts.filter((part) => part.trim().length > 0).join('\n\n')
}

function blockIdentity(log: WorkoutLog) {
  const number = logBlockNumber(log)
  return number != null ? `בלוק ${number}` : log.programId || log.programName || `block-${log.blockNumber ?? 'x'}`
}

function isActiveBlockLog(
  log: WorkoutLog,
  activeProgramId: string,
  activeProgramName: string,
) {
  const number = deriveBlockNumber('', activeProgramName)
  if (number != null && logBlockNumber(log) != null) return logBlockNumber(log) === number
  return (!!activeProgramId && log.programId === activeProgramId) || (!!activeProgramName && log.programName === activeProgramName)
}

function weightNearDate(sorted: WeightEntry[], dateKey: string): number | null {
  if (!sorted.length) return null
  let before: WeightEntry | null = null
  let after: WeightEntry | null = null
  for (const entry of sorted) {
    const key = entry.loggedAt.slice(0, 10)
    if (key <= dateKey) before = entry
    if (key >= dateKey && !after) after = entry
  }
  return (before ?? after)?.weightKg ?? null
}

function formatPastBlockSnapshots(
  logs: WorkoutLog[],
  activeProgramId: string,
  activeProgramName: string,
  sortedWeights: WeightEntry[],
): string {
  const groups = new Map<string, WorkoutLog[]>()
  for (const log of logs) {
    if (isActiveBlockLog(log, activeProgramId, activeProgramName)) continue
    const key = blockIdentity(log)
    const curr = groups.get(key) ?? []
    curr.push(log)
    groups.set(key, curr)
  }
  if (!groups.size) return ''

  const lines = [...groups.entries()]
    .map(([key, group]) => {
      const ordered = [...group].sort((a, b) =>
        workoutPerformedOn(a).localeCompare(workoutPerformedOn(b)),
      )
      const first = ordered[0]
      const last = ordered.at(-1)
      if (!first || !last) return ''
      const start = workoutPerformedOn(first)
      const end = workoutPerformedOn(last)
      const name = key.startsWith('בלוק ') ? key : first.programName.trim() || 'בלוק קודם'
      const startW = weightNearDate(sortedWeights, start)
      const endW = weightNearDate(sortedWeights, end)
      const days = new Set(ordered.map((log) => workoutPerformedOn(log))).size
      const span = Math.round((startOfDay(new Date(end)).getTime() - startOfDay(new Date(start)).getTime()) / 86400000) + 1
      const perWeek = (days / Math.max(1, span / 7)).toFixed(1)
      const keyChanges = buildStrengthRowsFromLogs(ordered)
        .map((row) => ({
          row,
          label: formatStrengthDelta(row),
          score: Math.abs(row.weightDelta) * 10 + Math.abs(row.repsDelta),
        }))
        .filter((item): item is typeof item & { label: string } =>
          Boolean(item.label),
        )
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((item) => item.label)
      const weightPart =
        startW != null || endW != null
          ? `משקל ${fmtNum(startW, 2)} -> ${fmtNum(endW, 2)} ק״ג`
          : ''
      const details = [
        weightPart,
        `${days} אימונים, כ-${perWeek} בשבוע`,
        keyChanges.length ? `שינויי מפתח: ${keyChanges.join(', ')}` : '',
      ].filter(Boolean)
      return `- ${name} (${start} עד ${end}): ${details.join(' | ')}`
    })
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'he'))

  if (!lines.length) return ''
  return `## היסטוריית בלוקים קודמים\n${lines.join('\n')}`
}

export type AiExportInput = {
  setLogs: SetLog[]
  weightLogs: WeightEntry[]
  foodLogs: FoodLogEntry[]
  macroTargets: MacroTargets
  goal: GoalSettings
  phase: Phase
  workoutDays: WorkoutDay[]
  workoutTemplates: WorkoutTemplate[]
  profile: UserProfile
  activityLogs: ActivityLog[]
  lifestyleLogs: LifestyleLogs
  phaseHistory: PhaseHistoryEntry[]
  workoutLogs: WorkoutLog[]
  activeProgramId: string
  activeProgramName: string
  routines: Routine[]
  focusTracks: FocusTrack[]
  consistencyDayMarks: ConsistencyDayMarks
  consistencyWeekNotes: ConsistencyWeekNotes
  weekStartsOn: WeekStartDay
  savedMeals: SavedMeal[]
  recipes: Recipe[]
  morningRoutine: MorningRoutineState
  skillTree: SkillTreeState
  /** Monthly body-fat & circumference log (chronological). */
  bodyLogHistory: BodyLogEntry[]
  /** Started blocks, for comparing measurements between them. */
  blockPeriods: BlockPeriod[]
  coach: CoachState
}

/** 1. The goal, word for word, plus the structured numbers the app calculates with. */
function goalSection(input: AiExportInput): string {
  const { coach, goal, phase } = input
  const facts = [
    goal.masterTargetWeightKg != null ? `משקל יעד: ${goal.masterTargetWeightKg} ק״ג` : '',
    goal.masterTargetBodyFatPct != null ? `שומן יעד: ${goal.masterTargetBodyFatPct}%` : '',
    `יחס כתפיים:מותן יעד: ≥ ${coach.goal.shoulderWaistTarget}`,
    phase !== 'maintain' ? `המדרגה הנוכחית (ממוצע 7 ימים): ${cycleWeights(input)}` : '',
  ].filter(Boolean)
  return [coach.goal.text.trim(), `- ${facts.join(' | ')}`].filter(Boolean).join('\n\n')
}

/** 2. Body metrics, weight trend and the decision rule; every reading carries its date. */
function bodySection(input: AiExportInput): string {
  const { profile, coach, macroTargets, bodyLogHistory, weightLogs } = input
  const latest = latestBodyStats(bodyLogHistory)
  const sorted = [...weightLogs].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
  const weighIn = sorted.filter((w) => w.weightKg > 0).at(-1)
  const trend = computeWeightTrend(weightLogs, {
    phaseType: input.phase,
    rateMinKg: coach.cycle.rateMinKg,
    rateMaxKg: coach.cycle.rateMaxKg,
    weekNotes: input.consistencyWeekNotes,
  })
  const avg14 = rollingWeightAverage(weightLogs, 14)
  const fat = bodyLogHistory.some((e) => e.bodyFatPct != null)
    ? formatDatedFat(bodyLogHistory, weightLogs)
    : profile.estimatedBodyFatPct != null
      ? `${profile.estimatedBodyFatPct}% (הערכה מהפרופיל, בלי תאריך מדידה)`
      : NA
  const dayMacros = macrosByDay(input.foodLogs)
  const minDayCalories = Math.max(200, Math.round((macroTargets.calories || 0) * 0.25))
  const lifestyle = [
    profile.avgSleepHours != null ? `שינה ממוצעת: ${fmtNum(profile.avgSleepHours, 1)} ש׳` : '',
    profile.activityLevel ? `רמת פעילות: ${ACTIVITY_LEVEL_LABELS[profile.activityLevel]}` : '',
    profile.workStyle ? `עבודה: ${WORK_STYLE_LABELS[profile.workStyle]}` : '',
  ].filter(Boolean)
  const photoDate = livePhotos(coach)[0]?.date
  const foodLog = formatFoodLogs(input.foodLogs, input.savedMeals, input.recipes)
  const lifestyleLog = Object.entries(input.lifestyleLogs)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .flatMap(([date, entry]) => {
      const parts = [
        entry.steps != null ? `${entry.steps} צעדים` : '',
        entry.sleepHours != null ? `${fmtNum(entry.sleepHours, 1)} ש׳ שינה` : '',
        entry.recovery != null ? `התאוששות ${entry.recovery}/10` : '',
      ].filter(Boolean)
      return parts.length ? [`- ${date} · ${parts.join(' · ')}`] : []
    })

  return joinSections([
    [
      '## מדדי גוף',
      `- גיל: ${fmtNum(profile.age)} | מין: ${profile.sex ? SEX_LABELS[profile.sex] : NA} | גובה: ${fmtNum(profile.heightCm)} ס״מ${profile.wristCm != null ? ` | פרק כף יד: ${profile.wristCm} ס״מ` : ''}`,
      `- שקילה אחרונה: ${weighIn ? `${fmtNum(weighIn.weightKg, 2)} ק״ג (${weighIn.loggedAt.slice(0, 10)})` : NA} | משקל בתחילת המחזור: ${coach.cycle.startWeightKg.toFixed(1)} ק״ג | BMI: ${fmtNum(calcBmi(weighIn?.weightKg ?? null, profile.heightCm), 1)}`,
      `- אחוז שומן: ${fat}`,
      `- היקף מותן: ${latest.waistCm != null ? `${latest.waistCm} ס״מ (${latest.waistDate})` : NA}`,
      `- יחס כתפיים:מותן: ${latest.shoulderWaistRatio != null ? `${latest.shoulderWaistRatio.toFixed(2)} (${latest.shoulderWaistDate})` : 'עוד לא נמדד'} | יעד ≥ ${coach.goal.shoulderWaistTarget}`,
      photoDate ? `- תמונות התקדמות אחרונות: ${photoDate} (לא מצורפות)` : '',
      lifestyle.length ? `- ${lifestyle.join(' | ')}` : '',
      profile.injuries?.trim() ? `- רגישויות מפרקיות / פציעות: ${profile.injuries.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    [
      '## מגמת משקל וכלל ההחלטה',
      `- ממוצע 7 ימים: ${fmtNum(trend.avg7d, 2)} ק״ג (${trend.count7d} שקילות)${avg14 != null ? ` | ממוצע 14 ימים: ${fmtNum(avg14, 2)} ק״ג` : ''}`,
      `- קצב שבועי: ${fmtSigned(trend.weeklyRate)} ק״ג | שבוע קודם: ${fmtSigned(trend.prevWeeklyRate)} ק״ג | טווח תקין: ${trend.targetRateLabel}`,
      `- מצב: ${trend.statusLabel} | פעולה: ${trend.action} | סיבה: ${trend.reason}`,
      input.phase === 'bulk' ? `- כלל: ${weightDecisionRule(coach.cycle)}` : '',
      '- "חריגה" היא רק כשהקצב מחוץ לטווח שבועיים ברצף. שבוע בודד הוא רעש.',
    ]
      .filter(Boolean)
      .join('\n'),
    [
      '## תזונה',
      `- המשתמש לא סופר קלוריות. מקפיד על ${fmtNum(macroTargets.protein)} ג׳ חלבון. הכיול לפי מגמת משקל.`,
      `- יעדי מאקרו בפרופיל (רקע בלבד): ${fmtNum(macroTargets.calories)} קק״ל | שומן ${fmtNum(macroTargets.fats)} ג׳ | פחמימות ${fmtNum(macroTargets.carbs)} ג׳`,
      profile.supplements?.trim() ? `- תוספי תזונה: ${profile.supplements.trim()}` : '',
      profile.avoidFoods?.trim() ? `- מאכלים שנמנעים מהם: ${profile.avoidFoods.trim()}` : '',
      profile.allergies?.trim() ? `- אלרגיות: ${profile.allergies.trim()}` : '',
      formatMacroAverage('ממוצע מאקרו 7 ימים (רק ימים שנרשמו)', rollingMacroAverage(dayMacros, 7, minDayCalories)),
      foodLog ? `### יומן מזון (עד ${RECENT_WORKOUT_DAYS} ימים)\n${foodLog}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    formatBodyLogSection(bodyLogHistory, weightLogs, measuresByBlock(bodyLogHistory, input.blockPeriods)),
    lifestyleLog.length ? `## שינה, צעדים והתאוששות (14 ימים)\n${lifestyleLog.join('\n')}` : '',
  ])
}

function paceStatus(pace: CyclePace): string {
  const expected = `משקל צפוי להיום ${pace.expectedKg.toFixed(1)} ק"ג, סטייה מותרת ±${PACE_TOLERANCE_KG} ק"ג`
  if (pace.status == null || pace.aheadKg == null) return `אין עדיין שקילות (${expected})`
  const kg = Math.abs(pace.aheadKg).toFixed(1)
  const label = pace.status === 'on_pace' ? 'בקצב' : pace.status === 'ahead' ? `מקדים ב-${kg} ק"ג` : `מאחור ב-${kg} ק"ג`
  return `${label} (${expected})`
}

/** 3. The long plan, the active cycle with its end condition, then finished cycles and blocks. */
function cycleSection(input: AiExportInput): string {
  const { goal, coach, phase, phaseHistory } = input
  const c = coach.cycle
  const plan = planProgress(coach.plan, localDateKey())
  const average = sevenDayAverage(input.weightLogs, localDateKey())
  const progress = cycleProgress(c, average)
  const points: Record<(typeof PLAN_POINTS)[number][0], string> = {
    milestoneDate: `${PLAN_MILESTONE.weightKg} ק"ג · ${PLAN_MILESTONE.bodyFatPct}% שומן`,
    targetDate: [
      goal.masterTargetWeightKg != null ? `${goal.masterTargetWeightKg} ק"ג` : '',
      goal.masterTargetBodyFatPct != null ? `${goal.masterTargetBodyFatPct}% שומן` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  }
  const pace = cyclePace(c, goal.startDate, average.avg, localDateKey())
  const history = phaseHistory.map((h) => {
    const name = h.name?.trim() || PHASE_LABELS[h.phase]
    const change = h.startWeightKg != null && h.endWeightKg != null ? ` (${fmtSigned(h.endWeightKg - h.startWeightKg, 1)})` : ''
    const waist = h.startWaistCm != null && h.endWaistCm != null ? ` | מותן (רקע): ${h.startWaistCm} ➔ ${h.endWaistCm} ס״מ` : ''
    return `- ${name} (${PHASE_LABELS[h.phase]}): ${h.startDate} עד ${h.endDate} | ממוצע 7 ימים: ${fmtNum(h.startWeightKg, 1)} ➔ ${fmtNum(h.endWeightKg, 1)} ק״ג${change}${waist}`
  })
  return joinSections([
    [
      '## התוכנית הגדולה',
      `- יום ${plan.day} מתוך ${plan.total} | ${coach.plan.startDate} עד ${coach.plan.targetDate}`,
      `- ${PLAN_POINTS.map(([key, label]) => `${label}: ${points[key]} · עד ${coach.plan[key]}`).join(' | ')}`,
    ].join('\n'),
    [
      '## המחזור הנוכחי',
      `- ${goal.phaseName || DEFAULT_PHASE_NAME} (${PHASE_LABELS[phase]}) | התחלה: ${goal.startDate} | תאריך יעד קבוע: ${c.targetEndDate}`,
      `- שבוע ${pace.week}/${pace.weeks} | ${pace.daysLeft >= 0 ? `נותרו ${pace.daysLeft} ימים` : `תאריך היעד עבר לפני ${-pace.daysLeft} ימים`}`,
      phase !== 'maintain' ? `- קצב מול המסלול הליניארי: ${paceStatus(pace)}` : '',
      phase !== 'maintain'
        ? `- התקדמות לפי ממוצע משקל 7 ימים: ${cycleWeights(input)}${progress.remaining ? ` (נותרו ${progress.remaining.toFixed(1)} ק"ג)` : ''}`
        : '',
      phase !== 'maintain'
        ? `- תנאי סיום יחיד: ממוצע 7 ימים של ${c.targetWeightKg.toFixed(1)} ק"ג (לפחות ${CYCLE_MIN_WEIGH_INS} שקילות) | ${progress.reached ? 'התנאי התקיים' : 'עוד לא הגיע'}`
        : '',
      phase === 'bulk' ? `- קצב יעד: ${c.rateMinKg.toFixed(2)}–${c.rateMaxKg.toFixed(2)} ק"ג בשבוע` : '',
      c.nextStep.trim() ? `- אחריו: ${c.nextStep.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    history.length ? `## היסטוריית מחזורים קודמים\n${history.join('\n')}` : '',
    formatPastBlockSnapshots(
      input.workoutLogs,
      input.activeProgramId,
      input.activeProgramName,
      [...input.weightLogs].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)),
    ),
  ])
}

/** 5. One weekly count for everything: the tracker's. The running week is never a miss. */
function consistencySection(input: AiExportInput): string {
  const { goal, coach, weekStartsOn } = input
  const target = goal.weeklyWorkoutTarget || DEFAULT_WEEKLY_WORKOUTS
  const bonus = Math.max(target + 1, coach.cycle.weeklyBonusTarget)
  const rows = buildWeeklyCountRows({
    setLogs: input.setLogs,
    phaseStart: goal.startDate,
    target,
    dayMarks: input.consistencyDayMarks,
    weekNotes: input.consistencyWeekNotes,
    weekStartsOn,
  })
  const current = rows.find((r) => r.inProgress)
  const finished = rows.filter((r) => !r.inProgress)
  const met = finished.filter((r) => r.completed >= r.target).length
  const bonusWeeks = rows.filter((r) => r.completed >= bonus).length
  const lastFour = finished.slice(-4)
  const weekStart = startOfCalendarWeek(new Date(), weekStartsOn)
  const activities = formatActivitiesSummary(
    aggregateActivities(input.activityLogs.filter((a) => new Date(a.loggedAt) >= weekStart)),
  )
  const notes = rows.filter((r) => r.note)
  return joinSections([
    [
      '## עקביות אימונים',
      `- יעד שבועי: ${target} אימונים = שבוע מוצלח. ${bonus} = בונוס, לא חובה.`,
      current
        ? `- השבוע הנוכחי (שבוע ${current.week}): ${current.completed}/${target}, ${current.completed >= bonus ? 'בונוס' : current.completed >= target ? 'עמד ביעד' : 'בתהליך'}`
        : '',
      finished.length
        ? `- שבועות שהסתיימו (שבוע: בוצע/יעד): ${finished.map((r) => `${r.week}: ${r.completed}/${r.target}`).join(' · ')} | עמד ביעד ב-${met}/${finished.length} | שבועות בונוס: ${bonusWeeks}`
        : '',
      lastFour.length
        ? `- ממוצע ב-${lastFour.length} השבועות האחרונים: ${(lastFour.reduce((n, r) => n + r.completed, 0) / lastFour.length).toFixed(1)} אימונים בשבוע`
        : '',
      activities !== NA ? `- פעילויות נוספות השבוע: ${activities}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    notes.length
      ? `## הערות שבועיות שכתב המתאמן\n${notes
          .map(
            (r) =>
              `- שבוע ${r.week} (${r.start} עד ${r.end}): ${r.completed}/${r.target}${r.inProgress ? ' בתהליך' : ''} · ${(r.note ?? '').replace(/\s*\n+\s*/g, ' / ')}`,
          )
          .join('\n')}`
      : '',
  ])
}

/** 6. Active plan as a sequence, the rest-day focus sessions, and what was really done lately. */
function planSection(input: AiExportInput, days: WorkoutDay[], programName: string): string {
  const { coach, workoutLogs } = input
  const sequence = sequenceDays(days)
  const plan = planForDate({ days, logs: workoutLogs, marks: input.consistencyDayMarks, choices: coach.dayChoices })
  const line = (ex: Exercise, i: number, session?: WorkoutDay['sessions'][number]) =>
    `${i + 1}. ${ex.name} — ${prescription(ex, session)}`
  const body = sequence.map((day, at) => {
    const lists = [
      ...day.sessions.map((s) => s.exercises.map((ex, i) => line(ex, i, s))),
      ...(day.exercises.length ? [day.exercises.map((ex, i) => line(ex, i))] : []),
    ]
    const name = sessionRoleLabel(dayWorkoutName(day), day.sessions[0]?.sessionIntensity)
    return `### אימון ${at + 1} ברצף: ${name}\n${lists.flat().join('\n')}`
  })
  const focusSessions = restDayFocusSessions(coach, { templates: input.workoutTemplates, logs: workoutLogs })
  const recent = formatRecentWorkouts(workoutLogs)
  const waiting = plan.next ?? plan.day
  return joinSections([
    sequence.length
      ? [
          `## התוכנית הפעילה: ${programName}`,
          `- רצף של ${sequence.length} אימונים, לא ימי שבוע: ${sequenceLine(days)}`,
          waiting ? `- הבא ברצף: ${dayWorkoutName(waiting)}` : '',
          `- כללים: מקסימום ${MAX_TRAINING_STREAK} ימי אימון ברצף · שני אימוני משיכה כבדים לא ביומיים צמודים · עדיף שהמשולב יבוא לפני יום מנוחה`,
          `- מדיניות החלפה (בלוק חדש כל ~12 שבועות): ${BLOCK_POLICY}`,
          `- יום בלי כוח: ${LOW_ENERGY_RULE}`,
          '',
          body.join('\n'),
        ]
          .filter((l, i) => l !== '' || i === 6)
          .join('\n')
      : '',
    formatFocusSessionsSection(focusSessions, input.skillTree, {
      target: coach.focusTarget.perWeek,
      weekStartsOn: input.weekStartsOn,
    }),
    recent ? `## אימונים אחרונים (עד ${RECENT_WORKOUT_DAYS} ימים)\n${recent}` : '',
  ])
}

/** The "copy AI prompt" text, in the fixed order: goal first, calibration directive last. */
export function buildAiExportPrompt(input: AiExportInput): string {
  const { coach, skillTree, workoutLogs, setLogs, morningRoutine } = input
  const days = input.workoutDays
  const programName = input.activeProgramName.trim() || DEFAULT_ACTIVE_BLOCK_NAME
  const routines = formatRoutinesDump(input.routines)
  const tracks = formatFocusTracksDump(input.focusTracks.filter((t) => !t.archivedAt))
  return joinSections([
    goalSection(input),
    bodySection(input),
    cycleSection(input),
    `${COACH_LINEAGE_SECTION}\n- ציוד: לפי סעיף "ציוד" שבהגדרת היעד.${reachedHeaviestHandles(workoutLogs) ? ` ${HEAVY_HANDLES_ADVICE}` : ''}`,
    consistencySection(input),
    planSection(input, days, programName),
    formatBlockBenchmarkSection({
      tree: skillTree,
      candidates: buildBenchmarkCandidates({
        days,
        workoutLogs,
        setLogs,
        since: skillTree.blockStartDate,
        extraExercises: focusSkillItems(skillTree, 'both').map((i) => i.exercise),
        includeRetired: true,
      }),
    }),
    formatSkillTreeSection(skillTree, {
      workoutLogs,
      setLogs,
      weightLogs: input.weightLogs,
      bodyLog: input.bodyLogHistory,
      morningRoutine,
      programDays: days,
    }),
    tracks ? `## מעקב תרגול שבועי\n${tracks}` : '',
    formatMorningRoutineSection(morningRoutine, input.weekStartsOn),
    formatHabitsSection(coach),
    routines ? `## שגרות נוספות\n${routines}` : '',
    formatDeloadSection({ tree: skillTree, logs: workoutLogs, meta: coach.workoutMeta }),
    formatAiReviewSchedule({
      mainAnchor: input.profile.lastAiExportAt ?? input.goal.startDate,
      mainIntervalDays: input.profile.aiCheckinIntervalDays,
      morning: morningRoutine,
    }),
    calibrationDirective(input),
  ])
}

export type ImportPayload = {
  savedMeals?: Array<Partial<SavedMeal> & { name: string }>
  recipes?: Array<Partial<Recipe> & { name: string }>
  body_measurements_history?: unknown
  entities?: Record<string, unknown>
}

export function parseImportJson(raw: string): {
  savedMeals: SavedMeal[]
  recipes: Recipe[]
  bodyMeasurements: BodyMeasurement[]
} {
  const data = JSON.parse(raw) as ImportPayload | SavedMeal[] | Recipe[]
  const bodyMeasurements = Array.isArray(data)
    ? []
    : extractBodyMeasurementsHistory(data)

  const asMeals = (items: Array<Partial<SavedMeal> & { name: string }>) =>
    items.map((m) => ({
      id: m.id ?? crypto.randomUUID(),
      name: m.name,
      calories: Number(m.calories ?? 0),
      protein: Number(m.protein ?? 0),
      carbs: Number(m.carbs ?? 0),
      fats: Number(m.fats ?? 0),
      notes:
        typeof m.notes === 'string' && m.notes.trim()
          ? m.notes.trim()
          : undefined,
      kind: m.kind === 'item' ? ('item' as const) : ('meal' as const),
      servingGrams:
        m.servingGrams != null && Number.isFinite(Number(m.servingGrams))
          ? Number(m.servingGrams)
          : undefined,
    }))

  const asRecipes = (
    items: Array<
      Partial<Recipe> & {
        name: string
        protein?: number
        carbs?: number
        fats?: number
      }
    >,
  ) =>
    items.map((r) => ({
      id: r.id ?? crypto.randomUUID(),
      name: r.name,
      mealType: (r.mealType as Recipe['mealType']) ?? 'snacks',
      proteinG: Number(r.proteinG ?? r.protein ?? 0),
      calories: Number(r.calories ?? 0),
      carbsG: Number(r.carbsG ?? r.carbs ?? 0),
      fatsG: Number(r.fatsG ?? r.fats ?? 0),
      timeMin: Number(r.timeMin ?? 10),
      tags: r.tags ?? [],
      ingredients: r.ingredients ?? [],
      steps: r.steps ?? [],
      servingGrams:
        r.servingGrams != null && Number.isFinite(Number(r.servingGrams))
          ? Number(r.servingGrams)
          : undefined,
      servings:
        r.servings != null && Number.isFinite(Number(r.servings))
          ? Number(r.servings)
          : undefined,
      batchGrams:
        r.batchGrams != null && Number.isFinite(Number(r.batchGrams))
          ? Number(r.batchGrams)
          : undefined,
      description:
        typeof r.description === 'string' && r.description.trim()
          ? r.description.trim()
          : undefined,
      variations: Array.isArray(r.variations) ? r.variations : undefined,
    }))

  if (Array.isArray(data)) {
    const looksLikeRecipe = data.some(
      (item) => 'mealType' in item || 'ingredients' in item || 'steps' in item,
    )
    if (looksLikeRecipe) {
      return { savedMeals: [], recipes: asRecipes(data as Recipe[]), bodyMeasurements }
    }
    return {
      savedMeals: asMeals(data as SavedMeal[]),
      recipes: [],
      bodyMeasurements,
    }
  }

  return {
    savedMeals: asMeals(data.savedMeals ?? []),
    recipes: asRecipes(data.recipes ?? []),
    bodyMeasurements,
  }
}
