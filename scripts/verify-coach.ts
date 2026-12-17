/**
 * Verifies the coaching logic: workout sequence, weight trend, deload signals,
 * name merges, durations, body-log ratio and the order of the AI export.
 *
 * Run: npm run verify:coach   (DUMP=1 also prints the whole export)
 */
import { createOfficialPrograms, SEED_WORKOUT_TEMPLATES } from '../src/data/workouts'
import { DEFAULT_GOAL, DEFAULT_PROFILE, DEFAULT_MACRO_BULK } from '../src/data/defaults'
import { exerciseFigureKind } from '../src/components/ExerciseStickmanSvg'
import { buildBenchmarkCandidates, withBlockBaseline } from '../src/lib/blockCycle'
import { bodyLogHistory, isQuarterlyDue, quarterlyDueDate, shoulderWaistRatio, type BodyLogState } from '../src/lib/bodyLog'
import { createDefaultCoach, cycleWaist, mergeCoach, normalizeCoach, planProgress, outsideVolumeLine, liveHabits } from '../src/lib/coach'
import { deloadStatus } from '../src/lib/deloadSignals'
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
import { localDateKey, normalizeProfile, type WeightEntry, type WorkoutLog } from '../src/lib/types'
import { computeWeightTrend, weeklyWeightChange } from '../src/lib/weightAnalytics'
import { workoutDurationMin } from '../src/lib/workoutDuration'

let failures = 0
function check(label: string, ok: boolean, detail = '') {
  if (!ok) failures += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`)
}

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
const ctx = { phaseType: 'bulk' as const, rateMinKg: 0.1, rateMaxKg: 0.25 }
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
check('plan day', planProgress(coach.plan, '2026-12-17').day === 71 && planProgress(coach.plan, '2026-12-17').total === 1180 && planProgress(coach.plan, '2031-01-01').day === 1180)
check('an older stored cycle keeps its waist limit', normalizeCoach({ cycle: { endWaistMinCm: 81, endBodyFatMinPct: 14 } }).cycle.endWaistCm === 81 && normalizeCoach({ cycle: {} }).plan.station2Date === '2029-12-31')
const waists = (...list: [string, number][]) => cycleWaist(list.map(([date, waistCm]) => ({ date, waistCm })), '2026-10-08', 80)
check('one measurement at 80 does not end the cycle', !waists(['2026-12-17', 78.5], ['2027-01-17', 80]).reached)
check('two in a row do', waists(['2027-01-17', 80], ['2027-02-17', 80.4]).reached)
check('two that are not in a row do not', !waists(['2027-01-17', 80], ['2027-02-17', 79.5], ['2027-03-17', 80]).reached)
const measured = (date: string) => [{ date, chestCm: 89, armCm: 33, thighCm: 60, calfCm: 34 }] as unknown as Parameters<typeof isQuarterlyDue>[0]
check('quarterly fields wait three months', isQuarterlyDue([], '2026-12-17') && quarterlyDueDate(measured('2026-12-17')) === '2027-03-17' && !isQuarterlyDue(measured('2026-12-17'), '2027-02-17') && isQuarterlyDue(measured('2026-12-17'), '2027-03-15'))
const two = weeklyWeightChange(weights([71.4, 71.2, 71.0]), today)
check('dashboard weight numbers', two.average?.toFixed(2) === '71.40' && two.change?.toFixed(2) === '0.20')

check('the heavy pronated pull-up is מתח בנים, the neutral / wide one is not', resolveExerciseAlias('מתח כבד בפרונציה (פירמידה הפוכה)') === 'מתח בנים' && resolveExerciseAlias('מתח באחיזה ניטרלית או רחבה (נפח מבוקר)') !== 'מתח בנים')

// --- deload
const pains = [log(daysAgo(4), names[0]!, []), log(daysAgo(1), names[1]!, [])]
const meta = Object.fromEntries(
  pains.map((l) => [l.id, { minimal: false, jointPain: true, jointArea: 'מרפק', durationMin: null, updatedAt: '' }]),
)
const deload = deloadStatus({ logs: pains, meta, weekSignals: {}, weekStartsOn: 0, blockStart: daysAgo(40) })
check('joint pain over 48 hours = one signal, no deload yet', deload.painSignal && deload.signals === 1 && !deload.recommend)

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
const tree = { ...createDefaultSkillTree(today), blockStartDate: daysAgo(60) }
const minimalLog = log(daysAgo(2), names[0]!, [['מתח בנים', [[25, 2]]]], 25)
coach.workoutMeta[minimalLog.id] = { minimal: true, jointPain: false, jointArea: '', durationMin: null, updatedAt: new Date().toISOString() }
const logs = [...history, minimalLog]
const setLogs = logs.flatMap((l) =>
  l.exercises.flatMap((e) =>
    e.sets.map((s, i) => ({ id: `${l.id}-${e.name}-${i}`, exerciseId: e.name, exerciseName: e.name, dayId: 'd', weightKg: s.weightKg ?? 0, reps: s.reps ?? 0, rpe: 0, loggedAt: l.completedAt })),
  ),
)
const goal = { ...DEFAULT_GOAL, startDate: '2026-10-08' }
const prompt = buildAiExportPrompt({
  setLogs, weightLogs: weights([71.4, 71.2, 71.0]), foodLogs: [], macroTargets: DEFAULT_MACRO_BULK, goal, phase: 'bulk',
  workoutDays: days, workoutTemplates: SEED_WORKOUT_TEMPLATES, profile: once, activityLogs: [], lifestyleLogs: {}, phaseHistory: [],
  workoutLogs: logs, activeProgramId: 'program-block-3', activeProgramName: 'בלוק 3', routines: [], focusTracks: [],
  consistencyDayMarks: {}, consistencyWeekNotes: {}, weekStartsOn: 0, savedMeals: [], recipes: [],
  morningRoutine: createDefaultMorningState(), skillTree: tree,
  bodyLogHistory: bodyLogHistory(bodyLog, { weightLogs: [], blockStartDate: tree.blockStartDate }), coach,
})
const order = [
  coach.goal.text.trim().split('\n')[0]!, '## מדדי גוף', '## מגמת משקל', '## התוכנית הגדולה', '## המחזור הנוכחי', '## רקע מתודולוגי', '## עקביות אימונים',
  '## התוכנית הפעילה', '## מיני-סשנים', '=== התקדמות כוח', '=== עץ מיומנויות', '## שגרת בוקר', '## הרגלי אורח חיים קבועים',
  '## סימני דילואד', '## הנחיית כיול ל-AI',
]
const at = order.map((s) => prompt.indexOf(s))
check('export sections exist, in the agreed order', at.every((n, i) => n >= 0 && (i === 0 ? n === 0 : n > at[i - 1]!)), at.join(','))
check('goal text is exported word for word', prompt.includes(coach.goal.text.trim()))
check('cycle ends by waist only, in two measurements', prompt.includes('תנאי סיום יחיד: מותן 80 ס״מ ומעלה בשתי מדידות רצופות') && !/שומן 14/.test(prompt))
check('plan and measurement rhythm are exported', /- יום \d+ מתוך 1180 \| 2026-10-08 עד 2029-12-31/.test(prompt) && prompt.includes('כל 3 חודשים: חזה, זרוע, ירך ושוק'))
check('no posing, no 3-phase skeleton', !/פוזינג|Blueprint|210 ימים|פריצה למשקל שיא/.test(prompt))
check('body fat carries date and weight', /13\.0?% · נמדד \d+\.\d+\.\d{4} ב-71\.3 ק"ג/.test(prompt))
const current = buildWeeklyCountRows({ setLogs, phaseStart: goal.startDate, target: 4, dayMarks: {}, weekNotes: {}, weekStartsOn: 0 }).find((r) => r.inProgress)!
check('the running week is neutral', prompt.includes(`השבוע הנוכחי (שבוע ${current.week}): ${current.completed}/4, בתהליך`))
check('minimum versions are listed', prompt.includes('גרסאות מינימום (נספרות כאימון): 1'))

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
const bulk = { phaseType: 'bulk' as const, rateMinKg: 0.1, rateMaxKg: 0.25 }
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

if (process.env.DUMP) console.log(`\n${prompt}`)
console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed')
process.exit(failures ? 1 : 0)
