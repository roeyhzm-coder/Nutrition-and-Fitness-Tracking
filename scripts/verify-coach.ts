/**
 * Verifies the coaching logic: workout sequence, weight trend, deload signals,
 * name merges, durations, body-log ratio and the order of the AI export.
 *
 * Run: npm run verify:coach   (DUMP=1 also prints the whole export)
 */
import { applyBlock3Prescription, B3_REV11_AT, createOfficialPrograms, ensureOfficialPlan, isStalePlan, resolveActiveProgramId, SEED_WORKOUT_TEMPLATES, WALL_HSPU_NAME } from '../src/data/workouts'
import { TRAINING_CONSTITUTION } from '../src/data/goalDefinition'
import { formatSkillTreeSection } from '../src/lib/skillTreeExport'
import { DEFAULT_GOAL, DEFAULT_PROFILE, DEFAULT_MACRO_BULK } from '../src/data/defaults'
import { exerciseFigureKind } from '../src/components/ExerciseStickmanSvg'
import { buildBenchmarkCandidates, withBlockBaseline } from '../src/lib/blockCycle'
import { blockWorkouts, copyAsNewBlock, logBlockNumber, nextBlockNumber, summarizeBlocks } from '../src/lib/blocks'
import { blockNumberInName, currentWorkoutName, renumberWorkoutNames } from '../src/lib/workoutNames'
import { blockMeasureDue, BODY_LOG_FIELDS, bodyLogHistory, measuresByBlock, normalizeBodyLog, shoulderWaistRatio, upsertBodyLogEntry, type BodyLogEntry, type BodyLogState } from '../src/lib/bodyLog'
import { activeFocusLabel, completionsInLastDays, focusWeek, newFocusSession, removeFocusSession, restDayFocusSessions, setFocusDone, setFocusTarget, withFocusSession } from '../src/lib/focusSessions'
import { groupTemplates } from '../src/lib/workoutLibrary'
import { createDefaultCoach, cyclePace, cyclePhase, cycleProgress, paceLabel, mergeCoach, normalizeCoach, planProgress, outsideVolumeLine, liveHabits } from '../src/lib/coach'
import { formatDeloadSection } from '../src/lib/deloadSchedule'
import { blockTimeline } from '../src/lib/blockCycle'
import { createHistoryEntry, summarizePhase } from '../src/lib/phaseHistory'
import { swapExerciseInList } from '../src/lib/exerciseSwap'
import { reconcileSlotDays } from '../src/lib/skillSlots'
import { defaultDeloadWeeks, mergeSkillTree, normalizeSkillTree } from '../src/lib/skillTree'
import { sevenDayAverage } from '../src/lib/weightAnalytics'
import { applyEditsToCloud, saveSyncBase } from '../src/lib/unsyncedEdits'
import { addRestoredToRemote, backupDataFromFile, mergeBackup, type BackupData } from '../src/lib/backup'
import { computeWeightTrend as trendOf } from '../src/lib/weightAnalytics'
import { buildAiExportPrompt, buildWeeklyCountRows } from '../src/lib/exportPrompt'
import { buildExportJson } from '../src/lib/dynamicExport'
import { createDefaultMorningState } from '../src/lib/morningRoutine'
import { similarNames } from '../src/lib/similarNames'
import { resolveExerciseAlias } from '../src/lib/exerciseAliases'
import { createDefaultSkillTree } from '../src/lib/skillTree'
import { dayWorkoutName, planForDate, sequenceDays, sequenceWarnings } from '../src/lib/trainingSequence'
import { calcNavyBodyFatPct, localDateKey, normalizeProfile, type WeightEntry, type WorkoutLog } from '../src/lib/types'
import { computeWeightTrend, weeklyWeightChange } from '../src/lib/weightAnalytics'
import { workoutDurationMin } from '../src/lib/workoutDuration'

let failures = 0
function check(label: string, ok: boolean, detail = '') {
  if (!ok) failures += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`)
}

const same0 = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const today = localDateKey()
function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return localDateKey(d)
}
let seq = 0
function log(date: string, workoutName: string, exercises: [string, [number, number][]][], minutes = 60): WorkoutLog {
  const start = new Date(`${date}T17:00:00`)
  return {
    id: `log-${(seq += 1)}`,
    programId: 'program-block-3',
    programName: 'בלוק 3',
    dayId: 'd',
    dayNumber: 1,
    workoutName,
    startedAt: start.toISOString(),
    completedAt: new Date(start.getTime() + minutes * 60000).toISOString(),
    performedOn: date,
    estimatedCalories: null,
    exercises: exercises.map(([name, sets]) => ({
      exerciseId: name,
      name,
      targetSets: sets.length,
      targetReps: '',
      sets: sets.map(([weightKg, reps]) => ({ weightKg, reps, done: true })),
    })),
  } as WorkoutLog
}

const days = createOfficialPrograms().find((p) => p.id === 'program-block-3')!.days

// --- sequence
const seqDays = sequenceDays(days)
check('five workouts in the sequence', seqDays.length === 5, seqDays.map(dayWorkoutName).join(' ← '))
check('no history → first workout', planForDate({ days, logs: [] }).day?.id === seqDays[0]!.id)
const names = seqDays.map(dayWorkoutName)
for (let i = 0; i < 5; i++) {
  const plan = planForDate({ days, logs: [log(daysAgo(i + 1), names[i]!, [])] })
  check(`after "${names[i]}" comes "${names[(i + 1) % 5]}"`, dayWorkoutName(plan.day!) === names[(i + 1) % 5])
}
const restDay = planForDate({
  days,
  logs: [log(daysAgo(1), names[0]!, [])],
  choices: { [today]: { kind: 'rest', dayId: null, updatedAt: '' } },
})
check('rest today keeps the next workout waiting', restDay.type === 'rest' && dayWorkoutName(restDay.next!) === names[1])
check(
  'three days in a row → soft warning',
  sequenceWarnings({ days, logs: [1, 2, 3].map((n) => log(daysAgo(n), names[1]!, [])) }, seqDays[2]!).length > 0,
)
check('mini-session does not move the sequence', planForDate({ days, logs: [log(today, 'מיני-סשן: עמידת ידיים', [])] }).source === 'sequence')

// --- weight trend
const ctx = { phaseType: 'bulk' as const, rateMinKg: 0.1, rateMaxKg: 0.2 }
const weights = (perWeek: [number, number, number]): WeightEntry[] =>
  perWeek.flatMap((kg, w) =>
    Array.from({ length: 7 }, (_, i) => ({ id: `w${w}-${i}`, weightKg: kg, loggedAt: `${daysAgo(w * 7 + i)}T07:00:00.000Z` }) as WeightEntry),
  )
check('0.2 kg/week is in range', computeWeightTrend(weights([71.4, 71.2, 71.0]), ctx).status === 'on_track')
check('one high week is not an alarm', computeWeightTrend(weights([71.7, 71.2, 71.0]), ctx).status === 'watch')
check('two high weeks → remove one carb serving', computeWeightTrend(weights([72.0, 71.5, 71.0]), ctx).action.includes('להוריד'))
check('two low weeks → add a serving', computeWeightTrend(weights([71.0, 71.0, 71.0]), ctx).action.includes('להוסיף'))

// --- habits, profile
const coach = createDefaultCoach()
check('calf volume line', !!outsideVolumeLine(liveHabits(coach))?.includes('~45') && !!outsideVolumeLine(liveHabits(coach))?.includes('~315'))
const once = normalizeProfile(DEFAULT_PROFILE)
check('creatine added once', once.supplements.split('קריאטין').length === 2 && normalizeProfile(once).supplements === once.supplements)
check('creatine removed by the user stays removed', normalizeProfile({ ...once, supplements: '' }).supplements === '')

// --- durations
check('real duration', workoutDurationMin(log(today, names[0]!, [], 62)) === 62)
check('a one-minute timer is unknown, not "1 minute"', workoutDurationMin(log(today, names[0]!, [], 1)) === null)

// --- strength: one peak, opening from the log
const pike = 'לחיצת כתפיים Pike ברגליים מוגבהות (Elevated Pike Push-ups)'
const rdl = 'דדליפט רומני ברגל אחת (Single-Leg RDL)'
const history = [
  log(daysAgo(40), 'דחיפה 3', [[pike, [[0, 5]]], [rdl, [[5.5, 8]]]]),
  log(daysAgo(30), 'דחיפה 3', [[pike, [[0, 8]]], [rdl, [[8, 8]]]]),
  log(daysAgo(20), 'דחיפה 3', [[pike, [[0, 5]]], [rdl, [[12, 8]]]]),
]
const candidates = withBlockBaseline(
  buildBenchmarkCandidates({ days, workoutLogs: history, setLogs: [], since: daysAgo(60), includeRetired: true }),
  {
    id: 'b', blockStartDate: daysAgo(60), recordedAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    rows: [{ exerciseName: rdl, kind: 'loaded', load: { weightKg: 12, reps: 8 }, source: 'handover' }],
  } as unknown as Parameters<typeof withBlockBaseline>[1],
)
const row = (name: string) => candidates.find((c) => c.exerciseName === name)
check('Pike: last 5, peak 8', row(pike)?.last?.reps === 5 && row(pike)?.peak?.reps === 8)
check('single-leg RDL opens at 5.5 from the log', row(rdl)?.baseline?.weightKg === 5.5)

const stale = [12, 5.5, 5.5, 8, 9].map((kg, i) => log(daysAgo(40 - i * 4), 'דחיפה 3', [[rdl, [[kg, 6]]]]))
const opened = buildBenchmarkCandidates({ days, workoutLogs: stale, setLogs: [], since: daysAgo(60), includeRetired: true }).find(
  (c) => c.exerciseName === rdl,
)
check('a prefilled 12 kg before weeks of 5.5 is not the opening', opened?.baseline?.weightKg === 5.5 && opened.peak?.weightKg === 9)

// --- one name per exercise
for (const [from, to] of [
  ['מתח פרונציה', 'מתח בנים'],
  ['שכיבות סמיכה מתפרצות בשיפוע שלילי', 'שכיבות סמיכה מתפרצות בשיפוע שלילי (ניתוק מלא)'],
  ['שכיבות שמיכה מתפרצות בשיפוע שלילי', 'שכיבות סמיכה מתפרצות בשיפוע שלילי (ניתוק מלא)'],
  ["ג'אמפ סקוואט", "ג'אמפ סקוואט עם משקולות יד (Dumbbell Jump Squat)"],
] as const) {
  check(`"${from}" is one exercise with "${to}"`, resolveExerciseAlias(from) === to && resolveExerciseAlias(to) === to)
}
check('other names stay separate', ['מתח חזה פרונציה', 'שכיבות סמיכה מתפרצות', 'מתח אוסטרלי פרונציה'].every((n) => resolveExerciseAlias(n) === n))
const known = ['מתח אוסטרלי בפרונציה', 'מתח בנים', 'לחיצת חזה עם משקולות']
check('a similar new name suggests the existing one', similarNames('מתח אוסטרלי פרונציה', known)[0] === 'מתח אוסטרלי בפרונציה')
check('a merged name suggests the name that replaced it', similarNames('מתח פרונציה', known)[0] === 'מתח בנים')
check('an existing or a truly new name gets no suggestion', !similarNames('מתח בנים', known).length && !similarNames('הליכת איכר', known).length)

// --- plan, cycle, measurement rhythm
check('plan day', planProgress(coach.plan, '2026-12-17').day === 71 && planProgress(coach.plan, '2026-12-17').total === 1361 && planProgress(coach.plan, '2031-01-01').day === 1361)
// The copy saved by the previous version: its target, dates and pace are replaced once, the user's own lines stay.
const savedBefore = {
  goal: { text: 'שורה שלי\nהגודל עולה בתחנות:\n- תחנה 2: 80–83 ק"ג, 2029–2030\nשיטה: 0.10–0.25 ק"ג בשבוע, חיטוב 6–8 שבועות\nתזונה: שלי\n\n### ציוד\nציוד ישן', station: 'תחנה 2', shoulderWaistTarget: 1.6, updatedAt: '2026-12-17T09:00:00.000Z' },
  plan: { startDate: '2026-10-08', station1Date: '2028-12-31', station2Date: '2029-12-31', updatedAt: '2026-12-17T09:00:00.000Z' },
  cycle: { baseWaistCm: 77.5, endWaistCm: 81, rateMinKg: 0.1, rateMaxKg: 0.25, nextStep: 'חיטוב קצר 6–8 שבועות' },
}
const revised = normalizeCoach(savedBefore)
check('the saved goal gets the new target and equipment, the rest stays', revised.goal.text.startsWith('שורה שלי\nיעד סופי: 80 ק"ג · 8% שומן') && revised.goal.text.includes('\nתזונה: שלי\n') && revised.goal.text.endsWith('· מגנזיום נוזלי') && !/תחנ|80–83|6–8 שב|0\.25|2029|ציוד ישן/.test(revised.goal.text))
check('the saved plan and cycle are revised', revised.plan.targetDate === '2030-06-30' && revised.plan.milestoneDate === '2028-12-31' && revised.cycle.rateMaxKg === 0.2 && revised.cycle.startWeightKg === 71 && revised.cycle.targetWeightKg === 76 && !revised.cycle.nextStep.includes('מותן'))
const later = normalizeCoach({ ...revised, plan: { ...revised.plan, targetDate: '2030-09-30' }, cycle: { ...revised.cycle, rateMaxKg: 0.3 } })
check('later edits stay', later.plan.targetDate === '2030-09-30' && later.cycle.rateMaxKg === 0.3 && later.goal.text === revised.goal.text)
const cycle = { startWeightKg: 71, targetWeightKg: 76 }
check('73.6 of 76: 2.4 kg to go', cycleProgress(cycle, { avg: 73.6, count: 7 }).remaining === 2.4 && !cycleProgress(cycle, { avg: 73.6, count: 7 }).reached)
check('the average at the target ends the cycle, one weigh-in does not', cycleProgress(cycle, { avg: 76, count: 4 }).reached && !cycleProgress(cycle, { avg: 76.5, count: 1 }).reached)
check('a cut counts down', cycleProgress({ startWeightKg: 76, targetWeightKg: 73.5 }, { avg: 75, count: 7 }).remaining === 1.5 && cycleProgress({ startWeightKg: 76, targetWeightKg: 73.5 }, { avg: 73.4, count: 7 }).reached)
check('no weigh-in this week → the last 7-day average', sevenDayAverage(weights([0, 73, 72]), today).avg === 73)
const byWaist = JSON.parse(JSON.stringify(createDefaultCoach()))
byWaist.goal = { ...byWaist.goal, updatedAt: '2026-12-17T08:00:00.000Z', text: 'שלי\nשיטה — התקרבות הדרגתית: חלון קבוע של מותן 76–80 ס"מ. כשהמותן מגיע ל-80 ס"מ בשתי מדידות רצופות: חיטוב.\nסוף' }
byWaist.cycle = { baseWaistCm: 77.5, endWaistCm: 80, nextStep: 'חיטוב קצר של 4–6 שבועות, עד מותן 76–77 ס"מ', rateMinKg: 0.1, rateMaxKg: 0.2, weeklyBonusTarget: 5, updatedAt: '2026-12-17T08:00:00.000Z' }
const toWeight = normalizeCoach(byWaist)
check('a saved waist cycle becomes a weight cycle', toWeight.cycle.targetWeightKg === 76 && !/מותן/.test(toWeight.cycle.nextStep) && toWeight.goal.text.startsWith('שלי\nשיטת המדרגות') && toWeight.goal.text.endsWith('\nסוף') && !/רצופות/.test(toWeight.goal.text))
const userTarget = normalizeCoach(JSON.parse(JSON.stringify({ ...toWeight, cycle: { ...toWeight.cycle, targetWeightKg: 77.5, updatedAt: '2026-12-18T08:00:00.000Z' } })))
check('an edited target weight is kept and wins the merge', userTarget.cycle.targetWeightKg === 77.5 && mergeCoach(toWeight, userTarget).cycle.targetWeightKg === 77.5)
// --- hard end date and pace
const firstCycle = coach.cycle
const paceOn = (avg: number | null, day = '2026-12-17') => cyclePace(firstCycle, '2026-10-08', avg, day)
check('the cycle ends on 2027-04-15: week 11 of 27, 189 days, 119 left', firstCycle.targetEndDate === '2027-04-15' && paceOn(73).totalDays === 189 && paceOn(73).week === 11 && paceOn(73).weeks === 27 && paceOn(73).daysLeft === 119)
check('expected weight follows the straight line', paceOn(73).expectedKg.toFixed(2) === '72.85' && paceOn(73, '2027-04-15').expectedKg === 76 && paceOn(73, '2027-04-15').week === 27)
check('within 0.35 kg is on pace, beyond it is ahead or behind', paceOn(73.2).status === 'on_pace' && paceOn(72.51).status === 'on_pace' && paceOn(73.6).status === 'ahead' && paceOn(72.4).status === 'behind' && paceOn(null).status === null)
check('pace wording', paceLabel(paceOn(73)) === '✓ בקצב הנכון ליעד' && paceLabel(paceOn(73.6)) === '↑ מקדים ב-0.7 ק"ג מהמסלול' && paceLabel(paceOn(72)) === '↓ מאחור ב-0.9 ק"ג מהמסלול')
const cutPace = (avg: number) => cyclePace({ startWeightKg: 76, targetWeightKg: 73.5, targetEndDate: '2027-05-20' }, '2027-04-15', avg, '2027-05-02')
check('in a cut, lighter than the line is ahead', cutPace(73.9).status === 'ahead' && cutPace(75.9).status === 'behind')
check('the phase is the direction of the cycle', cyclePhase(firstCycle) === 'bulk' && cyclePhase({ startWeightKg: 76, targetWeightKg: 73.5 }) === 'cut' && cyclePhase({ startWeightKg: 76, targetWeightKg: 76 }) === 'maintain')
const noEnd = JSON.parse(JSON.stringify({ ...coach, cycle: { ...coach.cycle, targetWeightKg: 77, targetEndDate: undefined, updatedAt: '2026-12-17T08:00:00.000Z' } }))
check('a saved cycle without an end date gets 2027-04-15 and keeps its edits', normalizeCoach(noEnd).cycle.targetEndDate === '2027-04-15' && normalizeCoach(noEnd).cycle.targetWeightKg === 77)
const movedEnd = normalizeCoach({ ...coach, cycle: { ...coach.cycle, targetEndDate: '2027-05-01', updatedAt: '2026-12-18T08:00:00.000Z' } })
check('an edited end date wins the merge both ways', mergeCoach(coach, movedEnd).cycle.targetEndDate === '2027-05-01' && mergeCoach(movedEnd, coach).cycle.targetEndDate === '2027-05-01')

// --- body fat and block measurements
const male = calcNavyBodyFatPct({ sex: 'male', waistCm: 78.5, neckCm: 34, heightCm: 182 })
check('Navy, male 182 / 78.5 / 34', male != null && Math.abs(male - 13.8) < 0.1, String(male))
const female = calcNavyBodyFatPct({ sex: 'female', waistCm: 70, neckCm: 32, hipCm: 95, heightCm: 165 })
const femaleExpected = 495 / (1.29579 - 0.35004 * Math.log10(70 + 95 - 32) + 0.221 * Math.log10(165)) - 450
check('Navy, female needs the hips', female != null && Math.abs(female - femaleExpected) < 0.01 && calcNavyBodyFatPct({ sex: 'female', waistCm: 70, neckCm: 32, heightCm: 165 }) === null, String(female))
check('every typed measurement has a guide', BODY_LOG_FIELDS.every((f) => f.cadence === 'calculated' || !!f.howTo))
const measuredOn = (date: string, extra: Partial<BodyLogEntry> = {}) => ({ date, waistCm: 77, chestCm: 98, armCm: 35, thighCm: 55, calfCm: 36, ...extra }) as BodyLogEntry
const block3 = { startDate: '2026-11-15', endDate: '2027-02-06', daysLeft: 51 }
check('a block without a full opening measurement asks for one', blockMeasureDue([], block3) === 'start' && blockMeasureDue([measuredOn('2026-10-01')], block3) === 'start' && blockMeasureDue([measuredOn('2026-11-10')], block3) === null)
check('the last week asks for the closing measurement', blockMeasureDue([measuredOn('2026-11-16')], { ...block3, daysLeft: 5 }) === 'end' && blockMeasureDue([measuredOn('2027-02-02')], { ...block3, daysLeft: 5 }) === null)
const byBlock = measuresByBlock(
  [measuredOn('2026-08-20', { armCm: 33 }), measuredOn('2026-11-15'), measuredOn('2026-12-15', { armCm: 35.5 })],
  [{ name: 'בלוק 3', startDate: '2026-11-15' }, { name: 'בלוק 2', startDate: '2026-08-16' }],
)
const armOf = (i: number) => byBlock[i]?.fields.find((f) => f.key === 'armCm')
check('measurements are compared block by block', byBlock.map((b) => b.name).join() === 'בלוק 3,בלוק 2' && armOf(0)?.change === 0.5 && armOf(0)?.first === 35 && armOf(1)?.change === 2 && armOf(0)?.vsPreviousBlock === 0.5)
const hipEntry = upsertBodyLogEntry({}, { date: '2026-12-17', note: '', bodyFatPct: null, waistCm: 70, neckCm: 32, hipCm: 95, chestCm: null, armCm: null, shouldersCm: null, thighCm: null, calfCm: null })
check('the hip measurement is stored and synced', Object.values(normalizeBodyLog(JSON.parse(JSON.stringify(hipEntry))))[0]?.hipCm === 95)

// --- rest-day focus sessions
const seeded = restDayFocusSessions(coach)
check('handstand and split focus sessions are ready', seeded.length === 2 && seeded.every((s) => s.exercises.length === 2) && ['sk-handstand', 'sk-splits'].every((id) => seeded.some((s) => s.skillTrackId === id)))
check('only the handstand is active', activeFocusLabel(seeded) === 'עמידת ידיים', String(activeFocusLabel(seeded)))
const storedBefore = JSON.parse(JSON.stringify(coach)) as { focusSessions: Record<string, { enabled: boolean; updatedAt: string; title: string }>; focusTarget?: unknown }
storedBefore.focusSessions['focus-splits'] = { ...storedBefore.focusSessions['focus-splits']!, enabled: true, title: 'שם ששונה', updatedAt: '2026-12-17T13:00:00.000Z' }
storedBefore.focusSessions['focus-handstand'] = { ...storedBefore.focusSessions['focus-handstand']!, enabled: false, updatedAt: '2026-12-17T13:00:00.000Z' }
delete storedBefore.focusTarget
const migratedCoach = normalizeCoach(storedBefore)
check('saved state: handstand on, split off, the rest of the edit kept, target 2', activeFocusLabel(restDayFocusSessions(migratedCoach)) === 'עמידת ידיים' && migratedCoach.focusSessions['focus-splits']!.title === 'שם ששונה' && migratedCoach.focusTarget.perWeek === 2)
const bothOn = withFocusSession(migratedCoach, { ...restDayFocusSessions(migratedCoach).find((s) => s.id === 'focus-splits')!, enabled: true })
check('switching it on later sticks, also against an old copy', normalizeCoach(mergeCoach(normalizeCoach(JSON.parse(JSON.stringify(bothOn))), normalizeCoach(storedBefore))).focusSessions['focus-splits']!.enabled)
const noFocus = removeFocusSession(removeFocusSession(coach, 'focus-handstand'), 'focus-splits')
check('both built-in sessions can be deleted for good', restDayFocusSessions(normalizeCoach(mergeCoach(normalizeCoach(storedBefore), normalizeCoach(JSON.parse(JSON.stringify(noFocus)))))).length === 0)
const own = withFocusSession(noFocus, { ...newFocusSession('', 'גשר'), exercises: seeded[0]!.exercises })
check('an own session needs no skill track', activeFocusLabel(restDayFocusSessions(normalizeCoach(JSON.parse(JSON.stringify(own))))) === 'גשר')
const marked = setFocusDone(setFocusDone(setFocusDone(coach, 'focus-handstand', '2026-12-14', true), 'focus-splits', '2026-12-14', true), 'focus-handstand', '2026-12-12', true)
const marksWeek = focusWeek(restDayFocusSessions(marked), 0, '2026-12-17')
check('the week counts days, from its own first day', marksWeek.count === 1 && marksWeek.days[0]!.date === '2026-12-13' && marksWeek.days[0]!.weekday === 'א׳' && focusWeek(restDayFocusSessions(marked), 6, '2026-12-17').count === 2)
check('the weekly target is saved and merged', normalizeCoach(mergeCoach(coach, setFocusTarget(coach, 3))).focusTarget.perWeek === 3)
const splitSession = seeded.find((s) => s.skillTrackId === 'sk-splits')!
const phone = setFocusDone(coach, splitSession.id, '2026-12-17', true)
const laptop = withFocusSession(coach, { ...splitSession, enabled: false, exercises: [{ ...splitSession.exercises[1]!, sets: 5, repsOrDuration: '30 שניות' }] })
const bothDevices = normalizeCoach(JSON.parse(JSON.stringify(mergeCoach(phone, laptop))))
const splitMerged = restDayFocusSessions(bothDevices).find((s) => s.id === splitSession.id)!
check('an edit on one device and a completion on another both survive', !splitMerged.enabled && splitMerged.exercises.length === 1 && splitMerged.exercises[0]!.sets === 5 && same0(splitMerged.completedDates, ['2026-12-17']))
check('completions: last 14 days, undo', completionsInLastDays(splitMerged, '2026-12-30') === 1 && completionsInLastDays(splitMerged, '2026-12-31') === 0 && restDayFocusSessions(setFocusDone(bothDevices, splitSession.id, '2026-12-17', false)).find((s) => s.id === splitSession.id)!.completedDates.length === 0)
check('a deleted session stays deleted after a merge', restDayFocusSessions(normalizeCoach(mergeCoach(removeFocusSession(coach, splitSession.id), coach))).length === 1)
check('a completion is not a workout and does not move the sequence', same0(phone.workoutMeta, coach.workoutMeta) && same0(phone.dayChoices, coach.dayChoices))
check('past mini-sessions count as completed days', restDayFocusSessions(coach, { logs: [log('2026-12-10', 'מיני-סשן: שפגאט רחב', [])] }).find((s) => s.id === splitSession.id)!.completedDates[0] === '2026-12-10')

// --- library by block
const groups = groupTemplates(SEED_WORKOUT_TEMPLATES, 3)
check('library groups', groups.map((g) => g.label).join(' | ') === 'בלוק 3 (פעיל) | בלוק 2 | בלוק 1 | אחר / מותאם אישית', groups.map((g) => `${g.label}: ${g.templates.length}`).join(' | '))
check('no focus session in the library', groups.every((g) => g.templates.every((t) => !t.name.startsWith('מיני'))) && groups[0]!.templates.length === 5 && groups[0]!.templates.every((t) => t.exercises.length === 6))
const two = weeklyWeightChange(weights([71.4, 71.2, 71.0]), today)
check('dashboard weight numbers', two.average?.toFixed(2) === '71.40' && two.change?.toFixed(2) === '0.20')

check('the heavy pronated pull-up is מתח בנים, the neutral / wide one is not', resolveExerciseAlias('מתח כבד בפרונציה (פירמידה הפוכה)') === 'מתח בנים' && resolveExerciseAlias('מתח באחיזה ניטרלית או רחבה (נפח מבוקר)') !== 'מתח בנים')

// --- deload
const pains = [log(daysAgo(4), names[0]!, []), log(daysAgo(1), names[1]!, [])]
const meta = Object.fromEntries(
  pains.map((l) => [l.id, { minimal: false, jointPain: true, jointArea: 'מרפק', durationMin: null, updatedAt: '' }]),
)
const blockTree = { ...createDefaultSkillTree('2026-12-17'), blockStartDate: '2026-11-15' }
const kindOn = (date: string) => blockTimeline(blockTree, date).kind
check('week 5 is regular, 51 days left', kindOn('2026-12-17') === 'training' && blockTimeline(blockTree, '2026-12-17').week === 5 && blockTimeline(blockTree, '2026-12-17').daysLeft === 51)
check('weeks 6 and 11 are deloads, 12 is tests', kindOn('2026-12-20') === 'deload' && kindOn('2027-01-24') === 'deload' && kindOn('2027-01-31') === 'benchmark' && kindOn('2027-01-03') === 'training' && kindOn('2027-02-07') === null)
check('saved trees get the default deload weeks, edits sync', same0(normalizeSkillTree({ ...blockTree, deloadWeeks: undefined }).deloadWeeks, [6, 11]) && same0(defaultDeloadWeeks(8), [4, 7]) && same0(mergeSkillTree(blockTree, normalizeSkillTree({ ...blockTree, deloadWeeks: [5, 10], settingsUpdatedAt: '2026-12-18T00:00:00.000Z' })).deloadWeeks, [5, 10]))
check('old joint-pain reports stay out of the export', !formatDeloadSection({ tree: blockTree }).includes('כאב') && Object.keys(meta).length === 2)

// --- figures of every Block 3 exercise
const b3Exercises = [...new Map(days.flatMap((d) => d.sessions.flatMap((s) => s.exercises)).map((e) => [e.name, e])).values()]
for (const e of b3Exercises) {
  check(`figure: ${e.name}`, exerciseFigureKind(e.name) !== 'generic', exerciseFigureKind(e.name))
}

// --- new stickmen
for (const [name, kind] of [
  ['Wall HSPU טווח מלא, חזה לקיר (Full Chest-to-Wall HSPU)', 'hspuFull'],
  ['דדליפט רומני בעמידת B עם 2 משקולות (B-Stance RDL)', 'bStanceRdl'],
  ['לחיצת חזה בשיפוע חיובי עם משקולות (30 מעלות)', 'inclinePress'],
  ['פשיטת מרפקים מעל הראש עם משקולת אחת (Overhead Triceps Extension)', 'overheadExtension'],
  ["ג'אמפ סקוואט עם משקולות יד (Dumbbell Jump Squat)", 'jumpSquat'],
  ['הרמת רגליים ישרות למוט (Toes To Bar)', 'toesToBar'],
  ['משיכות עקבים/בהונות מהקיר בעמידת ידיים (Heel & Toe Pulls)', 'heelPulls'],
  ['תרגול עלייה בבעיטה ליד הקיר (Kick-up Practice)', 'kickUp'],
  ['מתיחת צפרדע + נדנודי מקרבים (Frog Stretch)', 'frogStretch'],
  ['ישיבה בפישוק עם הטיה קדימה (Pancake)', 'pancake'],
  ['עמידת ידיים מול קיר: הרחקת רגל לסירוגין ונגיעות של שתי הרגליים מהקיר', 'handstandLegLift'],
  ['הרמות עקב על רגל אחת', 'singleLegCalfRaise'],
  ['עמידה על רגל אחת', 'singleLegStand'],
] as const) {
  check(`figure: ${name}`, exerciseFigureKind(name) === kind, exerciseFigureKind(name))
}

// --- export
const bodyLog: BodyLogState = {
  a: {
    id: 'a', date: daysAgo(23), bodyFatPct: 13, waistCm: 77.5, neckCm: 37, chestCm: 100, armCm: 35, shouldersCm: 118, thighCm: 55, calfCm: 36,
    navyFatPct: null, weightKg: 71.3, note: '', updatedAt: new Date().toISOString(),
  },
}
check('shoulder:waist ratio', shoulderWaistRatio(bodyLog.a!) === 1.52)
const tree = { ...createDefaultSkillTree(today), blockStartDate: daysAgo(32) }
const minimalLog = log(daysAgo(2), names[0]!, [['מתח בנים', [[25, 2]]]], 25)
coach.workoutMeta[minimalLog.id] = { minimal: true, jointPain: false, jointArea: '', durationMin: null, updatedAt: new Date().toISOString() }
const logs = [...history, minimalLog]
const setLogs = logs.flatMap((l) =>
  l.exercises.flatMap((e) =>
    e.sets.map((s, i) => ({ id: `${l.id}-${e.name}-${i}`, exerciseId: e.name, exerciseName: e.name, dayId: 'd', weightKg: s.weightKg ?? 0, reps: s.reps ?? 0, rpe: 0, loggedAt: l.completedAt })),
  ),
)
const goal = { ...DEFAULT_GOAL, startDate: '2026-10-08' }
const finished = createHistoryEntry(summarizePhase({
  phase: 'bulk', goal: { ...goal, startDate: daysAgo(60), phaseName: 'עלייה איטית' }, macroTargets: DEFAULT_MACRO_BULK, weightLogs: weights([76.1, 75.8, 75.6]), foodLogs: [],
  cycleStartWeightKg: 71, bodyLog: [{ date: daysAgo(61), waistCm: 77.5 }, { date: daysAgo(3), waistCm: 79.5 }],
}))
check('a finished cycle keeps name, dates, 7-day weights and waist', finished.name === 'עלייה איטית' && finished.endDate === today && finished.startWeightKg === 71 && finished.endWeightKg === 76.1 && finished.startWaistCm === 77.5 && finished.endWaistCm === 79.5)
check('a finished cycle survives the synced state', same0(normalizeCoach(JSON.parse(JSON.stringify({ ...coach, phases: { x: { entry: finished, updatedAt: '2026-12-17T10:00:00.000Z' } } }))).phases.x?.entry, finished))
const exportCoach = setFocusDone(withFocusSession(removeFocusSession(coach, 'focus-handstand'), { ...splitSession, exercises: [{ ...splitSession.exercises[1]!, name: 'פנקייק ערוך', sets: 4 }], enabled: true }), splitSession.id, today, true)
const prompt = buildAiExportPrompt({
  setLogs, weightLogs: weights([71.4, 71.2, 71.0]), foodLogs: [], macroTargets: DEFAULT_MACRO_BULK, goal, phase: 'bulk',
  workoutDays: days, workoutTemplates: SEED_WORKOUT_TEMPLATES, profile: once, activityLogs: [], lifestyleLogs: {}, phaseHistory: [finished],
  workoutLogs: logs, activeProgramId: 'program-block-3', activeProgramName: 'בלוק 3', routines: [], focusTracks: [],
  consistencyDayMarks: {}, consistencyWeekNotes: {}, weekStartsOn: 0, savedMeals: [], recipes: [],
  morningRoutine: createDefaultMorningState(), skillTree: tree,
  bodyLogHistory: bodyLogHistory(bodyLog, { weightLogs: [], blockStartDate: tree.blockStartDate }), coach: exportCoach,
  blockPeriods: [{ name: 'בלוק 3', startDate: tree.blockStartDate }],
})
const order = [
  coach.goal.text.trim().split('\n')[0]!, '## מדדי גוף', '## מגמת משקל', '## התוכנית הגדולה', '## המחזור הנוכחי', '## רקע מתודולוגי', '## עקביות אימונים',
  '## התוכנית הפעילה', '## אימוני פוקוס לימי מנוחה', '=== התקדמות כוח', '=== עץ מיומנויות', '## שגרת בוקר', '## הרגלי אורח חיים קבועים',
  '## דילואד ומבחנים', '## הנחיית כיול ל-AI',
]
const at = order.map((s) => prompt.indexOf(s))
check('export sections exist, in the agreed order', at.every((n, i) => n >= 0 && (i === 0 ? n === 0 : n > at[i - 1]!)), at.join(','))
check('goal text is exported word for word', prompt.includes(coach.goal.text.trim()))
check('cycle ends by the 7-day average weight only', prompt.includes('תנאי סיום יחיד: ממוצע 7 ימים של 76.0 ק"ג') && prompt.includes('71.0 ➔ 71.4 / 76.0 ק"ג') && !/תנאי סיום יחיד: מותן|מדידות רצופות|מתוך 80 ס/.test(prompt))
check('plan and measurement rhythm are exported', /- יום \d+ מתוך 1361 \| 2026-10-08 עד 2030-06-30/.test(prompt) && prompt.includes('בכל שינוי בלוק (תחילת/סיום בלוק)') && !/כל 3 חודשים/.test(prompt) && prompt.includes('### השוואת מדידות לפי בלוקים'))
check('pace, policy and equipment are exported', prompt.includes('קצב תקין בעלייה: 0.10–0.20 ק"ג בשבוע') && prompt.split('לא להציע להחליף אימון שלם באמצע בלוק.').length === 3 && prompt.includes('אין מקום לתרגילים עם רגליים ישרות קדימה'))
check('no old values anywhere', !/תחנ|80–83|8–9%|2029|1,?180|0\.25|6–8 שבועות/.test(prompt), prompt.match(/.*(תחנ|80–83|8–9%|2029|1,?180|0\.25|6–8 שבועות).*/g)?.join(' || '))
// The locked constitution names the generic Block 4+ rotation (משיכה A ← דחיפה A …); everything else carries the block number.
const planPrompt = prompt.split(TRAINING_CONSTITUTION).join('')
check('short workout names with the block number', prompt.includes('משיכה A3 ← דחיפה A3 ← משיכה B3 ← דחיפה B3 ← משולב 3') && !/דחיפה ורגליים [AB]|משיכה [AB](?!\d)/.test(planPrompt))
check('the locked training constitution is in the goal and in the AI calibration', coach.goal.text.includes(TRAINING_CONSTITUTION) && prompt.includes(`12. חוקת האימון הקבועה`) && prompt.split(TRAINING_CONSTITUTION).length === 3 && /80\/20/.test(TRAINING_CONSTITUTION) && TRAINING_CONSTITUTION.includes('משיכה A ← דחיפה A ← משיכה B ← דחיפה B') && TRAINING_CONSTITUTION.includes('70/30'))
check('a stored goal with the original methodology gets the constitution; a rewritten one stays', normalizeCoach({ ...coach, goal: { ...coach.goal, text: coach.goal.text.replace(TRAINING_CONSTITUTION, 'שיטת המאמן מבלוקים 1–2 נשמרת כבסיס: פירמידה הפוכה במשקל, עבודה מתפרצת, החזקות איזומטריות וסקילים. סדר בכל אימון: סקיל ← כוח ← השלמות היפרטרופיה.') } }).goal.text.includes(TRAINING_CONSTITUTION) && normalizeCoach({ ...coach, goal: { ...coach.goal, text: '### מתודולוגיה\nשלי' } }).goal.text === '### מתודולוגיה\nשלי')
check('no 3-phase skeleton', !/Blueprint|210 ימים|פריצה למשקל שיא/.test(prompt))
check('body fat carries date and weight', /13\.0?% · נמדד \d+\.\d+\.\d{4} ב-71\.3 ק"ג/.test(prompt))
const current = buildWeeklyCountRows({ setLogs, phaseStart: goal.startDate, target: 4, dayMarks: {}, weekNotes: {}, weekStartsOn: 0 }).find((r) => r.inProgress)!
check('the running week is neutral', prompt.includes(`השבוע הנוכחי (שבוע ${current.week}): ${current.completed}/4, בתהליך`))
check('the minimum version is gone from the export', !/מינימום היא|גרסת מינימום|גרסאות מינימום|מיני-סשנים/.test(prompt))
const exportPace = cyclePace(coach.cycle, goal.startDate, 71.4, today)
check('hard end date, week, days left and pace are exported', prompt.includes('תאריך יעד קבוע: 2027-04-15') && prompt.includes(`- שבוע ${exportPace.week}/27 | נותרו ${exportPace.daysLeft} ימים`) && /קצב מול המסלול הליניארי: (בקצב|מקדים|מאחור)/.test(prompt))
check('focus sessions are exported as edited, with their completions', prompt.includes('### שפגאט רחב (מסלול: ') && prompt.includes('פעיל · בוצע 1 פעמים ב-14 הימים האחרונים\n1. פנקייק ערוך — 4 × 45 שניות'))

check('focus target, this week and no deleted session in the export', prompt.includes('- יעד: 2 בשבוע · השבוע: 1/2\n- פוקוס פעיל כרגע: שפגאט רחב') && !prompt.includes('### עמידת ידיים'))
check('past cycles are exported, one line each', prompt.includes('## היסטוריית מחזורים קודמים\n- עלייה איטית (מסה): ') && prompt.includes('ממוצע 7 ימים: 71.0 ➔ 76.1 ק״ג (+5.1) | מותן (רקע): 77.5 ➔ 79.5 ס״מ'))
check('fixed deload weeks and this week are exported', prompt.includes('דילואד קבוע בבלוק 3: שבועות 6 ו-11 · שבוע מבחנים: 12 · סטטוס השבוע הנוכחי: שבוע 5 מתוך 12') && !/סימני דילואד|לפי סימנים/.test(prompt))
check('workout duration is ignored and never printed', prompt.includes('התעלם תמיד ממשך האימון (דקות) — הטיימר נשאר לעיתים פתוח ברקע ואין לו משמעות.') && !/^- \d{4}-\d\d-\d\d · .*\(\d+ דק/m.test(prompt))
check('no posing rule, no joint-pain check-in, RIR', !prompt.includes('פוזינג') && !prompt.includes('כאבי המפרקים') && prompt.includes('RIR 1-2') && !/RIR 2[-–]3/.test(prompt))
check('milestones carry weight, fat and date', prompt.includes('אבן דרך: 77 ק"ג · 10% שומן · עד 2028-12-31') && prompt.includes('יעד סופי: 80 ק"ג · 8% שומן · עד 2030-06-30'))

// --- JSON round trip
const stored: BackupData = {
  'tn.workoutLogs.v1': [minimalLog],
  'tn.setLogs': setLogs,
  'tn.weightLogs': [{ id: 'w1', weightKg: 72, loggedAt: '2026-12-01T08:00:00.000Z' }],
  'tn.coach.v1': coach,
  'tn.bodyLog.v1': bodyLog,
  'tn.profile.v1': { heightCm: 180 },
}
const fromFile = backupDataFromFile(buildExportJson({ backup: { version: 1, data: stored } }))!
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
check('backup file holds every stored value', same(fromFile, JSON.parse(JSON.stringify(stored))))
const wiped = mergeBackup({ 'tn.weightLogs': [{ id: 'seed-weight-x', weightKg: 70, loggedAt: '2026-10-08' }] }, fromFile)
check('import into a wiped device restores it exactly', Object.keys(wiped).length === Object.keys(fromFile).length && Object.keys(fromFile).every((k) => same(wiped[k], fromFile[k])))
const again = mergeBackup(wiped, fromFile)
check('importing twice adds nothing', same(again['tn.setLogs'], fromFile['tn.setLogs']) && same(again['tn.workoutLogs.v1'], fromFile['tn.workoutLogs.v1']) && same(again['tn.weightLogs'], fromFile['tn.weightLogs']))
const edited = mergeBackup({ ...wiped, 'tn.weightLogs': [{ id: 'w1', weightKg: 73, loggedAt: '2026-12-01T08:00:00.000Z' }, { id: 'w2', weightKg: 74, loggedAt: '2026-12-02T08:00:00.000Z' }] }, fromFile)
check('import keeps newer device entries', same((edited['tn.weightLogs'] as Array<{ weightKg: number }>).map((w) => w.weightKg), [73, 74]))
const legacyFile = backupDataFromFile(buildExportJson({ coach: [coach], bodyLog: [bodyLog], setLogs }))!
check('older export files still import', same(legacyFile['tn.coach.v1'], JSON.parse(JSON.stringify(coach))) && (legacyFile['tn.setLogs'] as unknown[]).length === setLogs.length)
check('unrelated file is not taken for a backup', backupDataFromFile('{"savedMeals":[]}') === null)
const cloudState = { foodCategories: [], weightLogs: [{ id: 'cloud', weightKg: 75, loggedAt: 'x' }], consistencyDayMarks: {} } as unknown as Parameters<typeof addRestoredToRemote>[0]
const localState = { foodCategories: [], weightLogs: [{ id: 'own', weightKg: 70, loggedAt: 'x' }], consistencyDayMarks: {} } as unknown as Parameters<typeof addRestoredToRemote>[1]
check('cloud entries survive a restore', same(addRestoredToRemote(cloudState, localState).weightLogs?.map((w) => w.id), ['cloud', 'own']))

// --- Offline edits against a cloud that moved on
const memory = new Map<string, string>()
Object.assign(globalThis, { localStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) } })
type Cloud = Parameters<typeof applyEditsToCloud>[0]
const w = (id: string, weightKg: number) => ({ id, weightKg, loggedAt: '2026-12-01T08:00:00.000Z' })
const synced = { phase: 'bulk', weightLogs: [w('a', 70), w('b', 71), w('c', 72), w('d', 73)], consistencyDayMarks: {}, foodCategories: [] } as unknown as Cloud
check('no earlier sync → no guess', applyEditsToCloud(synced, synced) === null)
saveSyncBase(synced)
const here = { ...synced, weightLogs: [w('a', 70.5), w('b', 71), w('d', 73), w('new-here', 75)] } as Cloud
const there = { ...synced, phase: 'cut', weightLogs: [w('a', 70), w('b', 71.9), w('c', 72), w('new-there', 76)] } as Cloud
const both = applyEditsToCloud(there, here)!
check('offline edits, additions and deletions survive, and so do the other device\'s', same(both.weightLogs?.map((r) => `${r.id}:${r.weightKg}`), ['a:70.5', 'b:71.9', 'new-there:76', 'new-here:75']) && both.phase === 'cut', both.weightLogs?.map((r) => `${r.id}:${r.weightKg}`).join(' '))

// --- Weight advice pauses after a drop or illness
const daysBefore = (n: number) => new Date(Date.UTC(2026, 11, 16 - n)).toISOString().slice(0, 10)
const series = (kg: (daysAgo: number) => number) => Array.from({ length: 35 }, (_, n) => ({ id: String(n), weightKg: kg(n), loggedAt: daysBefore(n) + 'T08:00:00' }))
const bulk = { phaseType: 'bulk' as const, rateMinKg: 0.1, rateMaxKg: 0.2 }
const fast = series((n) => 75 - n * 0.07)
check('two fast weeks in a row give advice with a reason', trendOf(fast, bulk, '2026-12-16').status === 'high' && trendOf(fast, bulk, '2026-12-16').reason.includes('שבועיים ברצף'))
const oneLowDay = series((n) => (n === 4 ? 72.5 : 75 - n * 0.07))
check('a single low day over 1 kg never pauses advice', trendOf(oneLowDay, bulk, '2026-12-16').status !== 'rebound')
const dropped = series((n) => (n >= 13 ? 75 : 73.2 + (12 - n) * 0.07))
check('a drop over 1 kg in the 7-day average pauses advice', trendOf(dropped, bulk, '2026-12-16').status === 'rebound', trendOf(dropped, bulk, '2026-12-16').reason)
const smallDrop = series((n) => (n >= 13 ? 75 : 74.2))
check('a drop under 1 kg in the average does not', trendOf(smallDrop, bulk, '2026-12-16').status !== 'rebound')
const note = (start: string, text: string) => ({ ...bulk, weekNotes: { [start]: { text, updatedAt: start } } })
check('a sick week in three weeks pauses advice', trendOf(fast, note('2026-11-29', 'הייתי חולה'), '2026-12-16').status === 'rebound')
check('an old sick week or another note does not', trendOf(fast, note('2026-11-01', 'חולה'), '2026-12-16').status === 'high' && trendOf(fast, note('2026-11-29', 'עבודה, חומוס'), '2026-12-16').status === 'high')

// --- workout names and blocks
check('old Block 3 names become the short ones, others stay', currentWorkoutName('דחיפה ורגליים A') === 'דחיפה A3' && currentWorkoutName('משולב') === 'משולב 3' && currentWorkoutName('משיכה 3') === 'משיכה 3' && currentWorkoutName('אימון שחייה') === 'אימון שחייה')
check('names are renumbered for a new block', same(renumberWorkoutNames(['משיכה A3', 'דחיפה A3', 'משיכה B3', 'דחיפה B3', 'משולב 3'], 4), ['משיכה A4', 'דחיפה A4', 'משיכה B4', 'דחיפה B4', 'משולב 4']) && same(renumberWorkoutNames(['משיכה 2', 'דחיפה 2', 'משיכה 2', 'משולב 2', 'שחייה'], 4), ['משיכה A4', 'דחיפה 4', 'משיכה B4', 'משולב 4', 'שחייה']))
check('block number in a name', blockNumberInName('משיכה A3') === 3 && blockNumberInName('דחיפה ורגליים 3') === 3 && blockNumberInName('אימון עצמאי') === null)
const fresh = createOfficialPrograms()
const before = fresh.map((p) =>
  p.id !== 'program-block-3'
    ? { ...p, archivedAt: undefined }
    : {
        ...p,
        rxRev: 7,
        days: p.days.map((d) => ({
          ...d,
          sessions: d.sessions.map((s) => ({
            ...s,
            name: s.name.replace('דחיפה ', 'דחיפה ורגליים ').replace(/ ?3$/, ''),
            exercises: s.exercises.map((e) => (e.name.includes('Archer Pull') ? { ...e, id: 'lsit', name: 'מתח ב-L-Sit (L-Sit Pull-ups)' } : { ...e, notes: 'הערה שלי' })).reverse(),
          })),
        })),
      },
)
const migratedPlan = applyBlock3Prescription({ programs: before, templates: SEED_WORKOUT_TEMPLATES, activeProgramId: 'program-block-3' })
const b3 = migratedPlan.programs.find((p) => p.id === 'program-block-3')!
const was = before.find((p) => p.id === 'program-block-3')!
check('workouts are renamed', b3.days.flatMap((d) => d.sessions.map((s) => s.name)).join() === 'משיכה A3,דחיפה A3,משיכה B3,דחיפה B3,משולב 3')
const listOf = (p: typeof b3, name: string) => p.days.flatMap((d) => d.sessions).find((s) => s.name === name)!.exercises
check('six exercises in each workout, with the agreed set counts', same0(b3.days.flatMap((d) => d.sessions.map((s) => [s.name, s.exercises.length, s.exercises.reduce((n, e) => n + e.sets, 0)])), [['משיכה A3', 6, 15], ['דחיפה A3', 6, 19], ['משיכה B3', 6, 16], ['דחיפה B3', 6, 19], ['משולב 3', 6, 17]]))
check('the templates hold the same six', b3.days.flatMap((d) => d.sessions).every((s) => same0(migratedPlan.templates.find((t) => t.id === s.sourceTemplateId)!.exercises.map((e) => e.name), s.exercises.map((e) => e.name))))
check('rows that stay are the user\'s own, untouched', b3.days.every((d, i) => d.sessions.every((s, j) => s.exercises.every((e) => { const old = was.days[i]!.sessions[j]!.exercises.find((x) => x.name === e.name); return !old || same0(old, e) }))))
check('the migration runs once', applyBlock3Prescription(migratedPlan).changed === false)
check('two devices build the same plan', same0(applyBlock3Prescription({ programs: before, templates: SEED_WORKOUT_TEMPLATES, activeProgramId: 'program-block-3' }).programs.find((p) => p.id === b3.id)!.days, b3.days))
const twist = listOf(b3, 'משיכה B3').at(-1)!
check('Russian Twist 3 × 12 at 2.5 kg, stamped at rev 11 (a later save wins)', twist.name.includes('Russian Twist') && twist.sets === 3 && twist.defaultWeightKg === 2.5 && twist.weight === '2.5 ק"ג' && twist.defaultsUpdatedAt === B3_REV11_AT)
// slot 3 overwritten with a pull workout of Block 1
const pull1 = SEED_WORKOUT_TEMPLATES.find((t) => t.id === 'tpl-b1-pull')!
const ownTemplates = migratedPlan.templates.map((t) => (t.id === 'tpl-b3-pull-b' ? { ...t, exercises: t.exercises.map((e) => (/Archer/.test(e.name) ? { ...e, defaultReps: 5, notes: 'שלי' } : e)) } : t))
const broken = { ...b3, rxRev: 9, days: b3.days.map((d) => (d.dayNumber === 3 ? { ...d, focus: 'משיכה 1', sessions: [{ id: 'x', name: 'משיכה 1', sourceTemplateId: 'tpl-b1-pull', exercises: pull1.exercises }] } : d)) }
const repair = (p: typeof b3) => applyBlock3Prescription({ programs: [p], templates: ownTemplates, activeProgramId: b3.id })
const repaired = repair(broken)
const slot3 = repaired.programs[0]!.days.find((d) => d.dayNumber === 3)!
check('slot 3 is משיכה B3 again, with its six exercises', dayWorkoutName(slot3) === 'משיכה B3' && same0(slot3.sessions[0]!.exercises.map((e) => e.name), SEED_WORKOUT_TEMPLATES.find((t) => t.id === 'tpl-b3-pull-b')!.exercises.map((e) => e.name)))
check('the repair keeps own rows, other slots, day ids and templates', slot3.sessions[0]!.exercises.some((e) => e.defaultReps === 5 && e.notes === 'שלי') && slot3.id === b3.days[2]!.id && same0(repaired.programs[0]!.days.filter((d) => d !== slot3), broken.days.filter((d) => d.dayNumber !== 3)) && repaired.templates === ownTemplates)

// --- rev 11: Push B3 slot 1 and the Russian Twist weight
const pushA = listOf(b3, 'דחיפה A3')
const driftB = { ...b3, rxRev: 10, days: b3.days.map((d) => ({ ...d, sessions: d.sessions.map((s) => s.name === 'דחיפה B3'
  ? { ...s, exercises: [{ ...pushA.find((e) => /פסאודו/.test(e.name))!, id: 'dup-pseudo' }, ...s.exercises.slice(1)] }
  : s.name === 'משיכה B3' ? { ...s, exercises: s.exercises.map((e) => (/Russian/.test(e.name) ? { ...e, weight: '8 ק"ג', defaultWeightKg: 8, defaultSets: e.defaultSets!.map((x) => ({ ...x, weightKg: 8 })), defaultsUpdatedAt: '2026-12-10T00:00:00.000Z' } : e)) } : s) })) }
const fixed11 = applyBlock3Prescription({ programs: [driftB], templates: migratedPlan.templates, activeProgramId: b3.id })
const pushB11 = listOf(fixed11.programs[0]!, 'דחיפה B3')
check('rev 11: Wall HSPU back in Push B3 slot 1, duplicate pseudo planche gone', pushB11[0]!.name === WALL_HSPU_NAME && !pushB11.some((e) => /פסאודו/.test(e.name)) && pushB11.some((e) => /30/.test(e.name)) && pushB11.length === 6, pushB11.map((e) => e.name).join(' | '))
check('rev 11: Push B3 rows 2-6 untouched, Push A3 keeps its pseudo planche', same0(pushB11.slice(1), listOf(driftB, 'דחיפה B3').slice(1)) && listOf(fixed11.programs[0]!, 'דחיפה A3').some((e) => /פסאודו/.test(e.name)))
const twist11 = listOf(fixed11.programs[0]!, 'משיכה B3').find((e) => /Russian/.test(e.name))!
check('rev 11: Russian Twist back on 2.5 kg in the plan', twist11.weight === '2.5 ק"ג' && twist11.defaultWeightKg === 2.5 && twist11.defaultSets!.every((x) => x.weightKg === 2.5) && twist11.id === listOf(driftB, 'משיכה B3').find((e) => /Russian/.test(e.name))!.id)
check('rev 11: runs once and is the same on every device', applyBlock3Prescription(fixed11).changed === false && same0(applyBlock3Prescription({ programs: [driftB], templates: migratedPlan.templates, activeProgramId: b3.id }).programs[0]!.days, fixed11.programs[0]!.days))
check('rev 11: a Push B3 that still has its Wall HSPU is not touched', same0(listOf(applyBlock3Prescription({ programs: [{ ...b3, rxRev: 10 }], templates: migratedPlan.templates, activeProgramId: b3.id }).programs[0]!, 'דחיפה B3'), listOf(b3, 'דחיפה B3')))

// --- equipment: parallettes + liquid chalk
const equipLine = prompt.split('\n').find((l) => l.startsWith('מתקן כוח'))!
check('AI export lists the parallettes and the liquid chalk, the rack note is intact', equipLine.includes('מקבילונים מעץ (40 ס"מ, קוטר 38 מ"מ)') && equipLine.includes('מגנזיום נוזלי') && equipLine.includes('אין מקום לתרגילים עם רגליים ישרות קדימה כמו מתח ב-L-Sit') && /L-Sit על הרצפה, Deficit Wall HSPU ועבודת פלאנש/.test(equipLine))
const savedGoal = (text: string, rev?: number) => {
  const { equipmentRev: _rev, ...goal } = createDefaultCoach().goal
  return normalizeCoach({ ...createDefaultCoach(), goal: { ...goal, text, updatedAt: '2026-12-18T06:00:00.000Z', ...(rev ? { equipmentRev: rev } : {}) } }).goal
}
const ownText = 'היעד שלי\n\n### ציוד\nמתקן שלי · ספסל\n\n### הערות\nשורה אחרונה'
const ownGoal = savedGoal(ownText)
check('a customized goal gets both items at the end of its equipment list only', ownGoal.text.replace(/ · מקבילונים מעץ.* · מגנזיום נוזלי/, '') === ownText && /ספסל · מקבילונים מעץ.* · מגנזיום נוזלי\n\n### הערות/.test(ownGoal.text))
check('the edit time of the goal stays (a newer copy still wins sync)', ownGoal.updatedAt === '2026-12-18T06:00:00.000Z')
check('added once: a second load changes nothing, a later deletion stays', same0(normalizeCoach({ ...createDefaultCoach(), goal: ownGoal }).goal, ownGoal) && savedGoal(ownText, 1).text === ownText)
check('only the missing item is added, bullets stay bullets', savedGoal('### ציוד\n- מקבילונים שקניתי\n- ספסל').text === '### ציוד\n- מקבילונים שקניתי\n- ספסל\n- מגנזיום נוזלי' && savedGoal('### ציוד\nמקבילונים · מגנזיום').text === '### ציוד\nמקבילונים · מגנזיום')

// --- rev 11: Handstand 5/5 → 3/5 (stage 4 active), focus Handstand + middle split
const seedTree = createDefaultSkillTree('2026-12-18')
const wrongTree = JSON.parse(JSON.stringify(seedTree))
for (const b of Object.values(wrongTree.branches) as { id: string; seedRev?: number; status: string; updatedAt: string }[]) {
  b.seedRev = 10
  b.updatedAt = '2026-12-17T20:00:00.000Z'
  b.status = b.id === 'sk-planche' || b.id === 'sk-handstand' ? 'active_focus' : 'queued_next_block'
}
for (const n of Object.values(wrongTree.nodes) as { branchId: string; seedRev?: number; tierStatus: string; updatedAt: string; progressions: unknown[] }[]) {
  n.seedRev = 10
  n.updatedAt = '2026-12-17T20:00:00.000Z'
  if (n.branchId === 'sk-handstand') { n.tierStatus = 'mastered'; n.progressions = [{ at: '2026-12-01T00:00:00.000Z', fromTitle: 'שלב 4', toTitle: 'שלב 5' }] }
}
const healed = normalizeSkillTree(wrongTree, '2026-12-18')
const hsTiers = [1, 2, 3, 4, 5].map((i) => healed.nodes[`sk-handstand-t${i}`]!.tierStatus)
check('Handstand: stages 1-3 mastered, stage 4 active, stage 5 locked', same0(hsTiers, ['mastered', 'mastered', 'mastered', 'active', 'locked']), hsTiers.join(','))
check('focus: Handstand + middle split, Planche queued, no plan rewind', healed.branches['sk-handstand']!.status === 'active_focus' && healed.branches['sk-splits']!.status === 'active_focus' && healed.branches['sk-planche']!.status !== 'active_focus' && !healed.branches['sk-handstand']!.rewindPending)
check('Handstand history kept and the fix wins sync', same0(healed.nodes['sk-handstand-t5']!.progressions, [{ at: '2026-12-01T00:00:00.000Z', fromTitle: 'שלב 4', toTitle: 'שלב 5' }]) && healed.nodes['sk-handstand-t5']!.updatedAt > '2026-12-17T20:00:00.000Z' && same0(mergeSkillTree(normalizeSkillTree(wrongTree, '2026-12-18'), healed).nodes, healed.nodes))
check('the fix runs once (an edit after it stays)', normalizeSkillTree({ ...healed, nodes: { ...healed.nodes, 'sk-handstand-t4': { ...healed.nodes['sk-handstand-t4']!, tierStatus: 'mastered' } } }, '2026-12-18').nodes['sk-handstand-t4']!.tierStatus === 'mastered')
const hsExport = formatSkillTreeSection(healed, { workoutLogs: [], setLogs: [], weightLogs: [], bodyLog: [], morningRoutine: createDefaultMorningState(), programDays: fixed11.programs[0]!.days })

check('export: Handstand 3/5 with stage 4 active', /Handstand & Freestanding HSPU[^\n]*3\/5 שלבים נשלטו/.test(hsExport), hsExport.split('\n').find((l) => l.includes('Handstand')))
check('the repair runs once and is the same on every device', !applyBlock3Prescription(repaired).changed && same0(repair(broken).programs[0]!.days, repaired.programs[0]!.days))
check('a healthy rev 9 plan is not touched', same0(repair({ ...b3, rxRev: 9 }).programs[0]!.days, b3.days))
// the user's own numbers, a focused stage and a later swap
const custom = { ...b3, rxRev: 8, days: b3.days.map((d) => ({ ...d, sessions: d.sessions.map((s) => ({ ...s, exercises: s.exercises.flatMap((e) => s.name === 'משיכה B3' && /RDL|Twist/.test(e.name) ? [] : s.name === 'משיכה B3' && e.name.startsWith('מתח בסופינציה') ? [{ ...e, id: 'stage', name: 'שלב בפוקוס', skillStageId: 'sk-x' }] : /RDL/.test(e.name) ? [{ ...e, defaultWeightKg: 23 }] : [e]) })) })) }
const again9 = applyBlock3Prescription({ programs: [custom], templates: SEED_WORKOUT_TEMPLATES, activeProgramId: b3.id }).programs[0]!
check('the block\'s own weight moves with an exercise, a focused stage keeps its place', listOf(again9, 'משיכה B3').find((e) => /RDL/.test(e.name))?.defaultWeightKg === 23 && listOf(again9, 'משיכה B3')[0]?.id === 'stage' && listOf(again9, 'משיכה B3').length === 6)
const userSwap = (from: RegExp, to: string) => b3.days.map((d) => ({ ...d, sessions: d.sessions.map((s) => ({ ...s, exercises: s.name === 'משיכה A3' ? swapExerciseInList(s.exercises, s.exercises.find((e) => from.test(e.name))!.name, { name: to, sets: 3, reps: '6' }, { keepId: true }).list : s.exercises })) }))
for (const to of ['טוויסט רוסי עם משקולת (Russian Twist)', 'Dragon Flag']) {
  const swapped = userSwap(/Wipers/, to)
  const after = reconcileSlotDays(swapped, createDefaultSkillTree('2026-12-17')).days
  check(`a swap to ${to} stays, same place and id`, same0(listOf({ ...b3, days: after }, 'משיכה A3'), listOf({ ...b3, days: swapped }, 'משיכה A3')) && listOf({ ...b3, days: after }, 'משיכה A3')[5]?.name === to && listOf({ ...b3, days: after }, 'משיכה A3')[5]?.id === listOf(b3, 'משיכה A3')[5]?.id)
}
check('a deleted block is not recreated, the open block stays active', !isStalePlan({ programs: [b3], templates: SEED_WORKOUT_TEMPLATES }) && ensureOfficialPlan({ programs: [b3], templates: [], activeProgramId: b3.id }).programs.length === 1 && resolveActiveProgramId({ programs: [b3, { ...b3, id: 'new' }], templates: [], activeProgramId: 'new' }) === 'new')
const blockLogs = [
  { ...log('2026-09-27', 'משיכה 2', [['מתח בנים', [[10, 5]]]]), programId: 'program-block-1', programName: 'בלוק 1' },
  { ...log('2026-10-20', 'משיכה 2', [['מתח בנים', [[25, 2], [20, 4]]]]), programId: 'program-block-2', programName: 'בלוק 2' },
  { ...log('2026-11-10', 'משיכה 2', [['מתח בנים', [[22.5, 3]]]]), programId: 'program-block-2', programName: 'בלוק 2' },
  log('2026-12-13', 'משיכה 3', [['מתח בנים', [[27.5, 2]]]]),
]
const archive = summarizeBlocks({ programs: migratedPlan.programs, activeProgramId: 'program-block-3', logs: blockLogs, tree })
const second = archive.find((b) => b.number === 2)!
const pullup = [...second.records.values()].find((r) => r.name === 'מתח בנים')
check('archive: the name decides the block, dates from the logs', logBlockNumber(blockLogs[0]!) === 2 && archive.map((b) => b.number).join() === '3,2,1' && second.workoutCount === 3 && second.startDate === '2026-09-27' && second.endDate === '2026-11-10' && archive[2]!.workoutCount === 0)
check('archive: last weight and best', pullup?.last.weightKg === 22.5 && pullup.best.weightKg === 25)
check('archive: a workout that repeats in the week appears once', blockWorkouts(second.program).length === 3)
const four = copyAsNewBlock(b3, { id: 'p4', number: nextBlockNumber(migratedPlan.programs, blockLogs), title: '' }, { stored: {}, logs: blockLogs })
const opened4 = four.days.flatMap((d) => d.sessions).find((s) => s.name === 'משיכה A4')?.exercises.find((e) => e.name === 'מתח בנים')
check('run again: Block 4 with fresh ids and the latest weights', four.name === 'בלוק 4' && !four.archivedAt && opened4?.defaultSets?.[0]?.weightKg === 27.5, JSON.stringify(opened4?.defaultSets))
check('a new block starts from its first workout', dayWorkoutName(planForDate({ days: four.days, logs: blockLogs }).day!) === dayWorkoutName(sequenceDays(four.days)[0]!))

if (process.env.DUMP) console.log(`\n${prompt}`)
console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed')
process.exit(failures ? 1 : 0)
