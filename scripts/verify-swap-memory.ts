/**
 * Swap memory, save-as-default persistence, order stability, library taxonomy
 * and "no external media links" — checked against the real functions.
 *
 * Run: npm run verify:swap
 */
import fs from 'node:fs'
import path from 'node:path'
import {
  EXERCISE_LIBRARY,
  MUSCLE_GROUPS,
  MUSCLE_GROUP_META,
  findLibraryMatch,
  inferMuscleGroup,
  libraryToExercise,
  swapTiers,
  type LibraryExercise,
  type MuscleGroup,
} from '../src/data/exerciseLibrary'
import { block3SeedExercises, createOfficialPrograms } from '../src/data/workouts'
import { ANTAGONIST_CUES, recommendAntagonist } from '../src/lib/antagonistPosing'
import {
  blockExerciseKey,
  defaultsFromExercise,
  defaultsFromLoggedSets,
  type ExerciseDefaultValues,
} from '../src/lib/exerciseDefaults'
import { reconcileWorkoutExercises, resolveExerciseDefaults } from '../src/lib/exerciseDefaultsResolve'
import {
  applyStoredDefaultsToPrograms,
  mergeExerciseDefaults,
  storedDefaultsFromValues,
  type ExerciseDefaultsMap,
} from '../src/lib/exerciseDefaultsStore'
import { swapExerciseInList } from '../src/lib/exerciseSwap'
import { createDefaultSkillTree, queueBranch } from '../src/lib/skillTree'
import { reconcileSlotDays } from '../src/lib/skillSlots'
import type { Exercise, LoggedExercise, WorkoutLog } from '../src/lib/types'

let failures = 0
function check(label: string, ok: boolean, detail = '') {
  if (!ok) failures += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`)
}
const perSet = (v: { defaultSets: { weightKg: number | null; reps: number | null }[] }) =>
  v.defaultSets.map((s) => `${s.weightKg ?? 'BW'}×${s.reps ?? '-'}`).join(' / ')

const BLOCK = 'program-block-3'
const t = (min: number) => new Date(Date.UTC(2026, 11, 14, 10, min)).toISOString()
const values = (sets: [number | null, number][]): ExerciseDefaultValues => ({
  sets: sets.length,
  weightKg: sets[0]![0],
  reps: sets[0]![1],
  defaultSets: sets.map(([weightKg, reps], i) => ({ setNumber: i + 1, weightKg, reps })),
  metric: 'reps',
})
/** What "save as default" writes: global + this block's row, one timestamp. */
function save(map: ExerciseDefaultsMap, name: string, v: ExerciseDefaultValues, at: string): ExerciseDefaultsMap {
  const rows = [storedDefaultsFromValues(name, v, at), storedDefaultsFromValues(name, v, at, BLOCK)]
  return mergeExerciseDefaults(map, Object.fromEntries(rows.map((r) => [r.exerciseKey, r])))
}
const resolveValues = (ex: Exercise, stored: ExerciseDefaultsMap, logs: WorkoutLog[] = []) =>
  defaultsFromExercise(resolveExerciseDefaults(ex, { blockId: BLOCK, stored, logs }).exercise)

// ─── Test 1: save-as-default persistence ─────────────────────────────────────
console.log('\n# Test 1 — save as default survives reload + stale remote pull')
{
  const pull = block3SeedExercises('pull').find((e) => e.name === 'מתח בנים')!
  const mine = values([[25, 2], [20, 4], [15, 6]])
  let local = save({}, pull.name, mine, t(10))
  // Reload: localStorage map is re-read as is; a stale device pushed an older row.
  const staleRemote = save({}, pull.name, values([[15, 6], [15, 6], [15, 6]]), t(1))
  local = mergeExerciseDefaults(local, staleRemote)
  check('stale remote row never replaces the newer save', perSet(local[blockExerciseKey(BLOCK, pull.name)]!) === '25×2 / 20×4 / 15×6')
  // Stale program blob from another device (old values, old stamp) is healed on pull.
  const programs = createOfficialPrograms()
  const healed = applyStoredDefaultsToPrograms(programs, local).programs
  const b3 = healed.find((p) => p.id === BLOCK)!
  const planCopy = b3.days.flatMap((d) => d.sessions.flatMap((s) => s.exercises)).find((e) => e.name === pull.name)!
  check('plan copy shows the saved values after the pull', perSet(defaultsFromExercise(planCopy)) === '25×2 / 20×4 / 15×6')
  check('next workout hydrates the saved values', perSet(resolveValues(pull, local)) === '25×2 / 20×4 / 15×6')
  // Newest wins: a finished workout after the save is the new default …
  const log: WorkoutLog = {
    id: 'l1', programId: BLOCK, programName: 'בלוק 3', dayId: 'd', dayNumber: 1, workoutName: 'משיכה 3',
    startedAt: t(20), completedAt: t(30), performedOn: '2026-12-14', estimatedCalories: null,
    exercises: [{ exerciseId: 'x', name: pull.name, targetSets: 3, targetReps: '6', sets: [
      { weightKg: 27.5, reps: 2, done: true }, { weightKg: 22.5, reps: 4, done: true }, { weightKg: 17.5, reps: 6, done: true },
    ] } as LoggedExercise],
  }
  check('a workout finished after the save wins', perSet(resolveValues(pull, local, [log])) === '27.5×2 / 22.5×4 / 17.5×6')
  // … and a later save wins over that workout.
  const later = save(local, pull.name, values([[30, 2], [25, 4], [20, 6]]), t(40))
  check('a save after that workout wins again', perSet(resolveValues(pull, later, [log])) === '30×2 / 25×4 / 20×6')
  // A program / template edit stamped after the block row wins over it.
  const edited = { ...pull, ...values([[26, 2], [21, 4], [16, 6]]), defaultSets: values([[26, 2], [21, 4], [16, 6]]).defaultSets, defaultsUpdatedAt: t(50) }
  check('a definition edited after the block row wins', perSet(resolveValues(edited, later)) === '26×2 / 21×4 / 16×6')
  // Skill slot back on its default (focus OFF) keeps the user's saved chin-up weights.
  const chin = 'מתח בנות עם משקל'
  const savedChin = save({}, chin, values([[27.5, 5], [25, 5], [22.5, 5]]), t(5))
  const tree = ['sk-one-arm', 'sk-muscle-up', 'sk-front-lever', 'sk-core-flag'].reduce(
    (tr, id) => queueBranch(tr, id),
    createDefaultSkillTree('2026-12-14'),
  )
  const restored = reconcileSlotDays(programs.find((p) => p.id === BLOCK)!.days, tree, t(60)).days
  const overlaid = applyStoredDefaultsToPrograms([{ ...programs.find((p) => p.id === BLOCK)!, days: restored }], savedChin).programs[0]!
  const chinCopy = overlaid.days.flatMap((d) => d.sessions.flatMap((s) => s.exercises)).find((e) => e.name === chin)
  check(
    'restored slot default shows the saved weights (not the 20 kg seed)',
    !!chinCopy && perSet(defaultsFromExercise(chinCopy)) === '27.5×5 / 25×5 / 22.5×5',
    chinCopy ? perSet(defaultsFromExercise(chinCopy)) : 'missing',
  )
}

// ─── Test 2: two-way swap memory ─────────────────────────────────────────────
console.log('\n# Test 2 — two-way swap memory (A → B → A → B)')
{
  const lib = (name: string) => EXERCISE_LIBRARY.find((i) => i.name === name)!
  const A = lib('מתח בנים')
  const B = lib('מתח באחיזה רחבה')
  const incoming = (item: LibraryExercise, stored: ExerciseDefaultsMap) => {
    const ex = resolveExerciseDefaults({ ...libraryToExercise(item), id: 'in' }, { blockId: BLOCK, stored, logs: [] }).exercise
    return ex
  }
  let stored = save({}, A.name, values([[25, 2], [20, 4], [15, 6]]), t(1))
  let list: Exercise[] = [
    { id: 'first', name: 'מתח בנות עם משקל', sets: 3, reps: '4-6' },
    { ...incoming(A, stored), id: 'a' },
    { id: 'row', name: 'חתירה ביד אחת עם משקולת יד (Single-Arm Dumbbell Row)', sets: 3, reps: '8' },
  ]
  // A → B: snapshot A, hydrate B (never saved → library prescription).
  stored = save(stored, A.name, defaultsFromExercise(resolveExerciseDefaults(list[1]!, { blockId: BLOCK, stored, logs: [] }).exercise), t(2))
  let res = swapExerciseInList(list, A.name, incoming(B, stored))
  list = res.list
  check('A → B in place (index 1, neighbours untouched)', res.status === 'replaced' && list[1]!.name === B.name && list[0]!.id === 'first' && list[2]!.id === 'row')
  check('B starts from the library prescription', perSet(defaultsFromExercise(list[1]!)) === perSet(defaultsFromExercise({ ...libraryToExercise(B), id: '' })))
  // Edit B → 18 × 8 and save as default.
  stored = save(stored, B.name, values([[18, 8], [18, 8], [18, 8]]), t(3))
  // B → A: snapshot B, A comes back with its exact sets.
  stored = save(stored, B.name, defaultsFromExercise(resolveExerciseDefaults(list[1]!, { blockId: BLOCK, stored, logs: [] }).exercise), t(4))
  res = swapExerciseInList(list, B.name, incoming(A, stored))
  list = res.list
  check('B → A restores 25 / 20 / 15 × 2 / 4 / 6', perSet(defaultsFromExercise(list[1]!)) === '25×2 / 20×4 / 15×6', perSet(defaultsFromExercise(list[1]!)))
  // A → B: B comes back with 18 × 8.
  res = swapExerciseInList(list, A.name, incoming(B, stored))
  list = res.list
  check('A → B restores 18 × 8', perSet(defaultsFromExercise(list[1]!)) === '18×8 / 18×8 / 18×8', perSet(defaultsFromExercise(list[1]!)))
  check('order after 3 swaps unchanged', list.map((e) => e.id).filter((id) => id === 'first' || id === 'row').join() === 'first,row' && list[0]!.id === 'first' && list[2]!.id === 'row')
  check('swap into a list that already has B is refused', swapExerciseInList(list, 'מתח בנות עם משקל', incoming(B, stored)).status === 'duplicate')
  check('keepId keeps the row id (active workout stays aligned)', swapExerciseInList(list, B.name, incoming(A, stored), { keepId: true }).list[1]!.id === list[1]!.id)
  // Active-workout snapshot = the logged sets on screen.
  const snap = defaultsFromLoggedSets([{ weightKg: 22.5, reps: 3, done: false }, { weightKg: 20, reps: 5, done: true }], 'reps')
  check('active-workout snapshot keeps every set', perSet(snap) === '22.5×3 / 20×5')
}

// ─── Test 3: order stability ─────────────────────────────────────────────────
console.log('\n# Test 3 — order stability (reorder → edit → save as default)')
{
  const lineup = block3SeedExercises('pull')
  const hydrate = (ex: Exercise): LoggedExercise => ({
    exerciseId: ex.id, name: ex.name, targetSets: ex.sets, targetReps: ex.reps,
    sets: [{ weightKg: 10, reps: 5, done: false }],
  })
  const current = lineup.map(hydrate).reverse() // user dragged into reverse order
  current[0] = { ...current[0]!, sets: [{ weightKg: 99, reps: 9, done: false }] } // edited weight
  // Save as default rewrites values (same ids) on every plan copy.
  const saved = lineup.map((e) => ({ ...e, defaultWeightKg: 99, defaultsUpdatedAt: t(5) }))
  check('save-as-default (same ids) → no realign, order + edits kept', reconcileWorkoutExercises(current, saved, hydrate) === null)
  // Swap in plan with keepId → same ids → still no realign.
  const swapped = swapExerciseInList(saved, lineup[1]!.name, { name: 'מתח באחיזה רחבה', sets: 3, reps: '6-8' }, { keepId: true }).list
  check('plan swap with keepId → no realign', reconcileWorkoutExercises(current, swapped, hydrate) === null)
  // A new exercise added to the plan → kept rows stay in the user's order.
  const added = [...saved, { id: 'new', name: 'הרמות ברכיים בתלייה (Hanging Knee Raises)', sets: 3, reps: '10' }]
  const re = reconcileWorkoutExercises(current, added, hydrate)!
  const keptOrder = re.filter((l) => l.exerciseId !== 'new').map((l) => l.exerciseId).join()
  check('plan change keeps the dragged order', keptOrder === current.map((l) => l.exerciseId).join())
  check('…and the edited weight', re.find((l) => l.exerciseId === current[0]!.exerciseId)!.sets[0]!.weightKg === 99)
}

// ─── Test 4: library taxonomy ────────────────────────────────────────────────
console.log('\n# Test 4 — library taxonomy, figures, posing')
{
  const expectedCue = (g: MuscleGroup): string | null => {
    if (g === 'pull_vertical' || g === 'pull_horizontal') return ANTAGONIST_CUES.pull
    if (g === 'push_horizontal' || g === 'push_vertical') return ANTAGONIST_CUES.push
    if (g === 'biceps') return ANTAGONIST_CUES.biceps
    if (g === 'triceps') return ANTAGONIST_CUES.triceps
    return null
  }
  const bad: string[] = []
  for (const g of MUSCLE_GROUPS) {
    const n = EXERCISE_LIBRARY.filter((i) => i.muscleGroup === g).length
    if (n < 4) bad.push(`${g}: ${n}`)
  }
  check('every muscle group has ≥ 4 entries (≥ 3 alternatives)', !bad.length, bad.join(', '))
  const figureBad = EXERCISE_LIBRARY.filter((i) => i.svgKey === 'generic' || i.svgKey === 'tricepsPushdown' || i.svgKey === 'benchPress')
  check('every library figure is specific (no generic / gym-machine figure)', !figureBad.length, figureBad.map((i) => i.name).join(', '))
  const cueBad = EXERCISE_LIBRARY.filter((i) => i.antagonistCue !== expectedCue(i.muscleGroup))
  check('every library posing cue matches its group', !cueBad.length, cueBad.map((i) => `${i.name}: ${i.antagonistCue}`).join(' | '))
  const parens = Object.values(ANTAGONIST_CUES).filter((c) => /[()]/.test(c))
  check('the four cues have no parentheses', !parens.length)
  const typeBad = EXERCISE_LIBRARY.filter((i) => i.workoutType !== MUSCLE_GROUP_META[i.muscleGroup].workoutType)
  check('workoutType follows muscleGroup', !typeBad.length)

  const names = [
    ...EXERCISE_LIBRARY.map((i) => i.name),
    ...(['pull', 'push', 'combo'] as const).flatMap((k) => block3SeedExercises(k).map((e) => e.name)),
  ]
  const tierBad: string[] = []
  const unknown: string[] = []
  for (const name of new Set(names)) {
    const tiers = swapTiers(name, EXERCISE_LIBRARY)
    if (!tiers.group) {
      unknown.push(name)
      continue
    }
    const type = MUSCLE_GROUP_META[tiers.group].workoutType
    if (!tiers.matches.length) tierBad.push(`${name}: no matches`)
    for (const m of tiers.matches) {
      if (m.muscleGroup !== tiers.group || m.workoutType !== type) tierBad.push(`${name} → ${m.name}`)
    }
    if (tiers.matches.some((m) => m.name === name) || tiers.sameType.some((m) => m.name === name)) tierBad.push(`${name}: offers itself`)
    if (tiers.sameType.some((m) => m.workoutType !== type || m.muscleGroup === tiers.group)) tierBad.push(`${name}: sameType tier`)
  }
  check('every Block 3 + library exercise resolves a muscle group', !unknown.length, unknown.join(', '))
  check('"מתאימים להחלפה" = same workoutType AND muscleGroup only', !tierBad.length, tierBad.slice(0, 6).join(' | '))
  const spot = (name: string, group: MuscleGroup) => {
    const g = inferMuscleGroup(name, EXERCISE_LIBRARY)
    check(`  ${name} → ${group}`, g === group, String(g))
  }
  spot('כפיפות פטיש / Zottman Curls עם משקולות יד', 'biceps')
  spot('מתח בנים', 'pull_vertical')
  spot('חתירה ביד אחת עם משקולת יד (Single-Arm Dumbbell Row)', 'pull_horizontal')
  spot('סקוואט בולגרי עם משקולות יד', 'legs_quad')
  spot('דדליפט רומני ברגל אחת (Single-Leg RDL)', 'legs_hinge')
  spot('הרחקות לצדדים (Lateral Raises)', 'delts_lateral')
  spot('לחיצת כתפיים Pike ברגליים מוגבהות (Elevated Pike Push-ups)', 'push_vertical')
  const curls = swapTiers('כפיפות פטיש / Zottman Curls', EXERCISE_LIBRARY).matches.map((m) => m.name)
  check('  Zottman swap never suggests pull-ups / rows', curls.every((n) => !/מתח|חתיר/.test(n)), curls.join(', '))
  check('  short names never fuzzy-match', findLibraryMatch('מתח', EXERCISE_LIBRARY) === null)
  check('  Wall Handstand Pushup keeps the push cue', recommendAntagonist('לחיצת כתפיים בעמידת ידיים על קיר (Wall Handstand Pushup)')?.pattern === 'push')
}

// ─── Test 5: no external media links ─────────────────────────────────────────
console.log('\n# Test 5 — no "תמונה" / external media links on workout cards')
{
  const roots = ['src/components', 'src/pages']
  const files: string[] = []
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (/\.tsx$/.test(e.name)) files.push(p)
    }
  }
  roots.forEach(walk)
  const hits = files.flatMap((f) =>
    fs
      .readFileSync(f, 'utf8')
      .split('\n')
      .map((line, i) => ({ f, i: i + 1, line }))
      .filter(({ line }) => /['"`>]\s*תמונה\s*['"`<]|\.(mediaUrl|imageUrl|photoUrl|videoUrl)\b|bind\('(mediaUrl|imageUrl)'\)/.test(line)),
  )
  check('zero media buttons / links in components + pages', !hits.length, hits.map((h) => `${h.f}:${h.i}`).join(', '))
}

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed')
process.exit(failures ? 1 : 0)
