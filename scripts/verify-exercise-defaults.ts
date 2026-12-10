/**
 * Regression check for exercise-default hydration: template switches
 * (דחיפה ↔ משיכה), block switches and sync merges must keep every saved
 * weight / reps / seconds value with zero index bleeding.
 *
 *   npm run verify:defaults
 */
import assert from 'node:assert/strict'
import {
  applyBlock3Prescription,
  BLOCK3_RX_REV,
  DEFAULT_ACTIVE_PROGRAM_ID,
  SEED_WORKOUT_TEMPLATES,
} from '../src/data/workouts'
import {
  blockExerciseKey,
  buildSetsFromDefaults,
  canonicalExerciseKey,
  defaultsFromExercise,
} from '../src/lib/exerciseDefaults'
import {
  reconcileWorkoutExercises,
  resolveExerciseDefaults,
  type ExerciseDefaultsContext,
} from '../src/lib/exerciseDefaultsResolve'
import {
  mergeExerciseDefaults,
  rekeyExerciseDefaults,
  type ExerciseDefaultsMap,
  type StoredExerciseDefaults,
} from '../src/lib/exerciseDefaultsStore'
import type {
  Exercise,
  ExerciseDefaultSet,
  ExerciseMetric,
  LoggedExercise,
  LoggedSet,
  WorkoutLog,
  WorkoutProgram,
} from '../src/lib/types'

let passed = 0
function check(name: string, fn: () => void) {
  fn()
  passed++
  console.log(`  ✓ ${name}`)
}

const BLOCK_2 = 'block-2'
const BLOCK_3 = 'block-3'

function template(id: string): Exercise[] {
  const tpl = SEED_WORKOUT_TEMPLATES.find((t) => t.id === id)
  assert.ok(tpl, `missing seed template ${id}`)
  return tpl.exercises.map((ex) => ({ ...ex }))
}

function row(
  name: string,
  sets: Array<[number | null, number | null]>,
  updatedAt: string,
  opts: { blockId?: string; metric?: ExerciseMetric } = {},
): StoredExerciseDefaults {
  const defaultSets: ExerciseDefaultSet[] = sets.map(([weightKg, reps], i) => ({
    setNumber: i + 1,
    weightKg,
    reps,
  }))
  return {
    exerciseKey: opts.blockId ? blockExerciseKey(opts.blockId, name) : canonicalExerciseKey(name),
    exerciseName: name,
    metric: opts.metric ?? 'reps',
    sets: defaultSets.length,
    defaultSets,
    updatedAt,
  }
}

function mapOf(...rows: StoredExerciseDefaults[]): ExerciseDefaultsMap {
  return Object.fromEntries(rows.map((r) => [r.exerciseKey, r]))
}

/** Same pipeline the session uses: resolve → LoggedExercise. */
function hydrate(ex: Exercise, ctx: ExerciseDefaultsContext): LoggedExercise {
  const resolved = resolveExerciseDefaults(ex, ctx)
  const defaults = defaultsFromExercise(resolved.exercise)
  return {
    exerciseId: ex.id,
    name: ex.name,
    targetSets: defaults.sets,
    targetReps: resolved.exercise.reps,
    defaultSets: defaults.defaultSets,
    metric: resolved.metric,
    defaultMetric: resolved.metric,
    sets: buildSetsFromDefaults(defaults),
  }
}

const values = (sets: LoggedSet[]) => sets.map((s) => [s.weightKg, s.reps])

const pull = template('tpl-b2-pull')
const push = template('tpl-b2-push')
const pyramid = pull.find((e) => e.name.includes('פירמידה'))!
const pushNames = new Set(push.map((e) => canonicalExerciseKey(e.name)))
const pullOnly = pull.filter((e) => !pushNames.has(canonicalExerciseKey(e.name)))

console.log('exercise defaults verification')

check('seed pyramid hydrates per set (no 3 × 17.5 kg)', () => {
  const logged = hydrate(pyramid, { blockId: BLOCK_2, stored: {}, logs: [] })
  assert.deepEqual(values(logged.sets), [
    [17.5, 6],
    [25, 4],
    [32.5, 2],
  ])
})

const saved = row(
  pyramid.name,
  [
    [20, 6],
    [27.5, 4],
    [35, 3],
  ],
  '2026-10-20T10:00:00.000Z',
)
const savedBlock2 = { ...saved, exerciseKey: blockExerciseKey(BLOCK_2, pyramid.name) }
const timed = pull.find((e) => !pushNames.has(canonicalExerciseKey(e.name)) && e !== pyramid)!
const savedTimed = row(
  timed.name,
  [
    [5, 45],
    [5, 40],
  ],
  '2026-10-20T10:00:00.000Z',
  { metric: 'seconds' },
)
const stored = mapOf(saved, savedBlock2, savedTimed)
const ctx2: ExerciseDefaultsContext = { blockId: BLOCK_2, stored, logs: [] }

check('saved per-set default wins (block priority)', () => {
  const resolved = resolveExerciseDefaults(pyramid, ctx2)
  assert.equal(resolved.source, 'block')
  assert.deepEqual(values(hydrate(pyramid, ctx2).sets), [
    [20, 6],
    [27.5, 4],
    [35, 3],
  ])
})

check('seconds metric + per-set seconds preserved', () => {
  const logged = hydrate(timed, ctx2)
  assert.equal(logged.metric, 'seconds')
  assert.deepEqual(values(logged.sets), [
    [5, 45],
    [5, 40],
  ])
})

check('דחיפה → משיכה switch: zero index bleeding', () => {
  // Push workout in progress with edited but uncommitted values everywhere.
  const pushWorkout = push.map((ex) => {
    const logged = hydrate(ex, ctx2)
    return { ...logged, sets: logged.sets.map(() => ({ weightKg: 99, reps: 99, done: false })) }
  })
  const pullIds = pull.map((ex, i) => ({ ...ex, id: `pull-${i}` }))
  const realigned = reconcileWorkoutExercises(pushWorkout, pullIds, (ex) => hydrate(ex, ctx2))
  assert.ok(realigned, 'lineup change must realign')
  assert.equal(realigned.length, pullIds.length)
  realigned.forEach((logged, i) => {
    assert.equal(logged.name, pullIds[i]!.name, 'exercise order follows the new template')
    assert.deepEqual(logged.sets, hydrate(pullIds[i]!, ctx2).sets, `${logged.name} hydrated by key`)
    assert.ok(logged.sets.every((s) => s.weightKg !== 99), `${logged.name} carried push values`)
  })
})

check('משיכה → דחיפה switch back restores push values', () => {
  const pullWorkout = pull.map((ex, i) => hydrate({ ...ex, id: `pull-${i}` }, ctx2))
  const pushIds = push.map((ex, i) => ({ ...ex, id: `push-${i}` }))
  const realigned = reconcileWorkoutExercises(pullWorkout, pushIds, (ex) => hydrate(ex, ctx2))!
  realigned.forEach((logged, i) => {
    assert.deepEqual(logged.sets, hydrate(push[i]!, ctx2).sets)
  })
  assert.ok(
    realigned.every((l) => !pullOnly.some((p) => p.name === l.name)),
    'no pull exercise survives a switch to push',
  )
})

check('completed sets survive a switch for the same exercise only', () => {
  const shared = { ...pyramid, id: 'a' }
  const done = { ...hydrate(shared, ctx2), sets: [{ weightKg: 22, reps: 6, done: true }] }
  const realigned = reconcileWorkoutExercises([done], [{ ...pyramid, id: 'b' }], (ex) => hydrate(ex, ctx2))!
  assert.equal(realigned[0]!.exerciseId, 'b')
  assert.deepEqual(values(realigned[0]!.sets), [[22, 6]])
})

check('unchanged lineup is left alone', () => {
  const workout = pull.map((ex) => hydrate(ex, ctx2))
  assert.equal(reconcileWorkoutExercises(workout, pull, (ex) => hydrate(ex, ctx2)), null)
})

check('new block falls back to the global default', () => {
  const resolved = resolveExerciseDefaults(pyramid, { blockId: BLOCK_3, stored, logs: [] })
  assert.equal(resolved.source, 'global')
  assert.deepEqual(values(hydrate(pyramid, { blockId: BLOCK_3, stored, logs: [] }).sets), [
    [20, 6],
    [27.5, 4],
    [35, 3],
  ])
})

check('returning to an old block months later restores that block', () => {
  const later = '2027-01-20T10:00:00.000Z'
  const block3 = row(pyramid.name, [[30, 5], [37.5, 3], [45, 2]], later, { blockId: BLOCK_3 })
  const global3 = row(pyramid.name, [[30, 5], [37.5, 3], [45, 2]], later)
  const map = mergeExerciseDefaults(stored, mapOf(block3, global3))
  assert.deepEqual(values(hydrate(pyramid, { blockId: BLOCK_2, stored: map, logs: [] }).sets), [
    [20, 6],
    [27.5, 4],
    [35, 3],
  ])
  assert.deepEqual(values(hydrate(pyramid, { blockId: BLOCK_3, stored: map, logs: [] }).sets), [
    [30, 5],
    [37.5, 3],
    [45, 2],
  ])
})

check('last completed log is used before seed data', () => {
  const ex = pullOnly.find((e) => e !== pyramid && e !== timed)!
  const log = (completedAt: string, kg: number): WorkoutLog => ({
    id: completedAt,
    programId: BLOCK_2,
    programName: 'בלוק 2',
    dayId: 'd',
    dayNumber: 1,
    workoutName: 'משיכה 2',
    startedAt: completedAt,
    completedAt,
    exercises: [
      {
        exerciseId: 'x',
        name: ex.name,
        targetSets: 2,
        targetReps: ex.reps,
        sets: [
          { weightKg: kg, reps: 6, done: true },
          { weightKg: kg + 2.5, reps: 5, done: true },
        ],
      },
    ],
  })
  const logs = [log('2026-10-21T10:00:00.000Z', 10), log('2026-10-01T10:00:00.000Z', 5)]
  const resolved = resolveExerciseDefaults(ex, { blockId: BLOCK_2, stored, logs })
  assert.equal(resolved.source, 'history')
  // Logged values fill the sets; the prescribed set count (3) is kept.
  assert.deepEqual(values(hydrate(ex, { blockId: BLOCK_2, stored, logs }).sets), [
    [10, 6],
    [12.5, 5],
    [12.5, 5],
  ])
})

check('older cloud payload never overwrites a newer local default', () => {
  const stale = row(pyramid.name, [[17.5, 6], [17.5, 6], [17.5, 6]], '2026-10-01T00:00:00.000Z')
  const merged = mergeExerciseDefaults(stored, mapOf(stale))
  assert.equal(merged, stored)
  assert.deepEqual(merged[canonicalExerciseKey(pyramid.name)]!.defaultSets, saved.defaultSets)
})

check('newer cloud default is adopted per key', () => {
  const fresh = row(pyramid.name, [[21, 6], [28, 4], [36, 3]], '2026-10-25T00:00:00.000Z')
  const merged = mergeExerciseDefaults(stored, mapOf(fresh))
  assert.deepEqual(merged[canonicalExerciseKey(pyramid.name)]!.defaultSets, fresh.defaultSets)
  assert.equal(merged[savedTimed.exerciseKey], stored[savedTimed.exerciseKey], 'other keys untouched')
})

// ---------------------------------------------------------------------------
// Block 3 · משיכה 3 scenarios (rev 5)
// ---------------------------------------------------------------------------
const OLD_NAME = 'מתח באחיזה ניטרלית או רחבה (נפח מבוקר)'
const NEW_NAME = 'מתח בנים'
const pull3 = template('tpl-b3-pull').map((ex, i) => ({ ...ex, id: `p3-${i}` }))
const pullups = pull3.find((e) => e.name === NEW_NAME)!
const pullLog = (completedAt: string, name: string, sets: Array<[number, number]>): WorkoutLog => ({
  id: completedAt,
  programId: BLOCK_3,
  programName: 'בלוק 3',
  dayId: 'd',
  dayNumber: 1,
  workoutName: 'משיכה 3',
  startedAt: completedAt,
  completedAt,
  exercises: [
    {
      exerciseId: pullups.id,
      name,
      targetSets: sets.length,
      targetReps: '5-6',
      sets: sets.map(([weightKg, reps]) => ({ weightKg, reps, done: true })),
    },
  ],
})

check('rename: tpl-b3-pull seed is "מתח בנים" (3 × 5-6, controlled volume)', () => {
  assert.ok(pullups, 'מתח בנים missing from tpl-b3-pull')
  assert.equal(pullups.sets, 3)
  assert.equal(pullups.reps, '5-6')
  assert.equal(pullups.effortTag, 'controlled_volume')
  assert.equal(canonicalExerciseKey(OLD_NAME), canonicalExerciseKey(NEW_NAME))
})

check('rename: rows saved under the old name move to "מתח בנים" with weights intact', () => {
  const at = '2026-12-08T18:00:00.000Z'
  const legacy: ExerciseDefaultsMap = {
    [OLD_NAME.toLowerCase()]: { ...row(NEW_NAME, [[22.5, 5], [15, 6], [15, 6]], at), exerciseKey: OLD_NAME.toLowerCase(), exerciseName: OLD_NAME },
    [`block:${BLOCK_3}|${OLD_NAME.toLowerCase()}`]: { ...row(NEW_NAME, [[22.5, 5], [15, 6], [15, 6]], at), exerciseKey: `block:${BLOCK_3}|${OLD_NAME.toLowerCase()}`, exerciseName: OLD_NAME },
  }
  const moved = rekeyExerciseDefaults(legacy)
  assert.deepEqual(Object.keys(moved).sort(), [canonicalExerciseKey(NEW_NAME), blockExerciseKey(BLOCK_3, NEW_NAME)].sort())
  assert.equal(moved[canonicalExerciseKey(NEW_NAME)]!.exerciseName, NEW_NAME)
  assert.deepEqual(values(hydrate(pullups, { blockId: BLOCK_3, stored: moved, logs: [] }).sets), [[22.5, 5], [15, 6], [15, 6]])
})

check('rename: old-name workout logs feed "מתח בנים" history', () => {
  const logs = [pullLog('2026-12-08T19:00:00.000Z', OLD_NAME, [[20, 6], [17.5, 6], [15, 6]])]
  const resolved = resolveExerciseDefaults(pullups, { blockId: BLOCK_3, stored: {}, logs })
  assert.equal(resolved.source, 'history')
})

check('rev 5 migration renames in place: id, order, weights and stamps kept', () => {
  const lineup = pull3.map((ex) =>
    ex.name === NEW_NAME
      ? { ...ex, name: OLD_NAME, defaultSets: [{ setNumber: 1, weightKg: 22.5, reps: 5 }, { setNumber: 2, weightKg: 15, reps: 6 }, { setNumber: 3, weightKg: 15, reps: 6 }], defaultsUpdatedAt: '2026-12-08T18:00:00.000Z' }
      : ex,
  )
  // User order: the pull-ups dragged to the top.
  const userOrder = [lineup[1]!, lineup[0]!, ...lineup.slice(2)]
  const program: WorkoutProgram = {
    id: DEFAULT_ACTIVE_PROGRAM_ID,
    name: 'בלוק 3',
    rxRev: 4,
    updatedAt: '2026-12-08T00:00:00.000Z',
    days: [{ id: 'day-1', dayNumber: 1, title: 'ראשון', focus: 'משיכה', isRest: false, exercises: [], sessions: [{ id: 's1', name: 'משיכה 3', sourceTemplateId: 'tpl-b3-pull', exercises: userOrder }] }],
  } as WorkoutProgram
  const out = applyBlock3Prescription({ programs: [program], templates: [], activeProgramId: program.id })
  const migrated = out.programs[0]!
  assert.equal(migrated.rxRev, BLOCK3_RX_REV)
  const after = migrated.days[0]!.sessions[0]!.exercises
  assert.deepEqual(after.map((e) => e.id), userOrder.map((e) => e.id), 'order kept')
  assert.equal(after[0]!.name, NEW_NAME)
  assert.deepEqual(after[0]!.defaultSets, userOrder[0]!.defaultSets, 'weights kept')
  assert.equal(after[0]!.defaultsUpdatedAt, userOrder[0]!.defaultsUpdatedAt)
  assert.equal(applyBlock3Prescription(out).changed, false, 'idempotent')
})

check('Scenario A: a saved default newer than the last workout loads exactly', () => {
  const stored3 = mapOf(
    row(NEW_NAME, [[22.5, 5], [15, 6], [15, 6]], '2026-12-09T10:00:00.000Z'),
    row(NEW_NAME, [[22.5, 5], [15, 6], [15, 6]], '2026-12-09T10:00:00.000Z', { blockId: BLOCK_3 }),
  )
  const logs = [pullLog('2026-12-08T19:00:00.000Z', NEW_NAME, [[15, 6], [15, 6], [15, 6]])]
  const ctx = { blockId: BLOCK_3, stored: stored3, logs }
  assert.equal(resolveExerciseDefaults(pullups, ctx).source, 'block')
  assert.deepEqual(values(hydrate(pullups, ctx).sets), [[22.5, 5], [15, 6], [15, 6]])
})

check('Scenario D: a workout finished after the saved default sets the next start', () => {
  const stored3 = mapOf(row(NEW_NAME, [[15, 6], [15, 6], [15, 6]], '2026-12-06T00:00:00.000Z', { blockId: BLOCK_3 }))
  const logs = [pullLog('2026-12-09T19:00:00.000Z', NEW_NAME, [[22.5, 5], [17.5, 6], [15, 6]])]
  const ctx = { blockId: BLOCK_3, stored: stored3, logs }
  assert.equal(resolveExerciseDefaults(pullups, ctx).source, 'history')
  assert.deepEqual(values(hydrate(pullups, ctx).sets), [[22.5, 5], [17.5, 6], [15, 6]])
})

check('seed only when there is neither a saved default nor a log', () => {
  const resolved = resolveExerciseDefaults(pullups, { blockId: BLOCK_3, stored: {}, logs: [] })
  assert.notEqual(resolved.source, 'history')
  assert.deepEqual(values(hydrate(pullups, { blockId: BLOCK_3, stored: {}, logs: [] }).sets), [[15, 6], [15, 6], [15, 6]])
})

check('Scenario B: a drag-reorder alone is never undone by a re-sync', () => {
  const ctx = { blockId: BLOCK_3, stored: {}, logs: [] }
  const active = pull3.map((ex) => hydrate(ex, ctx))
  const dragged = [active[1]!, active[0]!, ...active.slice(2)]
  // Same lineup (any order) → no realignment at all.
  assert.equal(reconcileWorkoutExercises(dragged, pull3, (ex) => hydrate(ex, ctx)), null)
})

check('Scenario B: a plan change mid-workout keeps the dragged order', () => {
  const ctx = { blockId: BLOCK_3, stored: {}, logs: [] }
  const active = pull3.map((ex) => hydrate(ex, ctx))
  const dragged = [active[1]!, active[0]!, ...active.slice(2)]
  const extra: Exercise = { id: 'new-1', name: 'תרגיל חדש', sets: 2, reps: '10' }
  const next = reconcileWorkoutExercises(dragged, [...pull3, extra], (ex) => hydrate(ex, ctx))!
  assert.deepEqual(next.map((l) => l.exerciseId), [...dragged.map((l) => l.exerciseId), 'new-1'])
})

check('Scenario C: saved order [מתח בנים, skill slot] matches by alias, not position', () => {
  // saveWorkoutExerciseOrder matches by canonicalExerciseKey: the old name in
  // an unmigrated list still lines up with the new name in the saved order.
  assert.equal(canonicalExerciseKey(` ${OLD_NAME} `), canonicalExerciseKey(NEW_NAME))
})

console.log(`\n${passed} checks passed`)
