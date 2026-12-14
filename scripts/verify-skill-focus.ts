/**
 * Verifies the Skill Tree focus toggle on the official Block 3 week:
 *  - every one of the 8 tracks swaps (1 in / 1 out) into its designated slot
 *    when it joins focus, and the plan returns to its baseline when it leaves;
 *  - Muscle-Up lands in the Pull Skill Slot of "משיכה 3" (Sun / Tue) without a
 *    duplicate High Pull-ups on Friday;
 *  - the reconcile is idempotent (a second pass changes nothing);
 *  - the rev-6 migration swaps Archer → weighted chin-ups in place, keeping
 *    every other exercise's id, order and saved per-set weights.
 *
 * Run: npm run verify:focus
 */
import {
  activateTier,
  createDefaultSkillTree,
  queueBranch,
  soloFocusInCategory,
  type SkillTreeState,
} from '../src/lib/skillTree'
import { describeFocusSwap, reconcileSlotDays } from '../src/lib/skillSlots'
import {
  CHINUP_WEIGHTED_NAME,
  block3SeedExercises,
  createOfficialPrograms,
  patchPullListRev6,
} from '../src/data/workouts'
import type { Exercise, WorkoutDay } from '../src/lib/types'

let failures = 0
function check(label: string, ok: boolean, detail = '') {
  if (!ok) failures += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`)
}

const lineup = (days: WorkoutDay[]) =>
  days.map((d) => d.sessions.map((s) => `${s.name}: ${s.exercises.map((e) => e.name).join(' | ')}`).join(' / '))

const program = createOfficialPrograms().find((p) => p.id === 'program-block-3')
if (!program) throw new Error('program-block-3 missing')

const TRACKS_PULL = ['sk-one-arm', 'sk-muscle-up', 'sk-front-lever', 'sk-core-flag']

// Baseline: default tree reconciled to its steady state.
const baseTree = createDefaultSkillTree('2026-12-14')
const steady = reconcileSlotDays(program.days, baseTree)
const baseDays = steady.days
check('baseline reconcile is idempotent', reconcileSlotDays(baseDays, baseTree).changes.length === 0)

const pull3 = (days: WorkoutDay[]) =>
  days.find((d) => d.sessions.some((s) => s.name.includes('משיכה')))?.sessions.find((s) => s.name.includes('משיכה'))
check('Pull 3 baseline has no Archer Pull-ups', !pull3(baseDays)?.exercises.some((e) => /archer|מתח קשת/i.test(e.name)))
const noChain = (days: WorkoutDay[]) => days.every((d) => dayNames(d).every((n) => !n.includes('|')))
const dayNames = (d: WorkoutDay) => d.sessions.flatMap((s) => s.exercises.map((e) => e.name))
check('no exercise name is an alias chain ("a|b")', noChain(baseDays))
const allQueued = TRACKS_PULL.reduce((t, id) => queueBranch(t, id), baseTree)
check(
  'no pull track in focus → Pull 3 slot holds "מתח בנות עם משקל"',
  !!pull3(reconcileSlotDays(baseDays, allQueued).days)?.exercises.some((e) => e.name === CHINUP_WEIGHTED_NAME),
)

const TRACKS = ['sk-one-arm', 'sk-muscle-up', 'sk-front-lever', 'sk-core-flag', 'sk-handstand', 'sk-planche', 'sk-pistol', 'sk-splits']

function focusOn(tree: SkillTreeState, branchId: string): SkillTreeState {
  const target = Object.values(tree.nodes)
    .filter((n) => n.branchId === branchId && !n.deleted && n.tierStatus !== 'mastered')
    .sort((a, b) => a.order - b.order)[0]
  if (!target) throw new Error(`no open tier in ${branchId}`)
  return soloFocusInCategory(activateTier(tree, target.id, { slotsApplied: true }), branchId)
}

for (const id of TRACKS) {
  // Start from a tree where this track is queued (so the toggle is a real "on").
  const queued = baseTree.branches[id]?.status === 'active_focus' ? queueBranch(baseTree, id) : baseTree
  const queuedDays = reconcileSlotDays(baseDays, queued).days
  const on = focusOn(queued, id)
  const r = reconcileSlotDays(queuedDays, on)
  const text = describeFocusSwap(r.changes)
  const morningOnly = Object.values(on.nodes).some(
    (n) => n.branchId === id && n.tierStatus === 'active' && n.slots.every((s) => s.target === 'morningA' || s.target === 'morningB'),
  )
  check(`${id}: focus ON swaps into the plan`, r.changes.length > 0 || morningOnly, text ?? (morningOnly ? 'morning-routine stage (no workout slot)' : 'no change'))
  const lengthsKept = r.days.every((d, i) =>
    d.sessions.every((s, j) => s.exercises.length === queuedDays[i]!.sessions[j]!.exercises.length),
  )
  // Splits is the one designed finisher (appended to Push 3, removed out of focus).
  check(`${id}: 1 in / 1 out (session sizes unchanged)`, lengthsKept || id === 'sk-splits')
  check(`${id}: no alias-chain names`, noChain(r.days))
  check(`${id}: idempotent`, reconcileSlotDays(r.days, on).changes.length === 0)
  // OFF = exactly the plan the resulting tree gives from scratch (a rival
  // pull track auto-queued by the ON toggle stays queued).
  const offTree = queueBranch(on, id)
  const off = reconcileSlotDays(r.days, offTree)
  check(
    `${id}: focus OFF restores the plan`,
    JSON.stringify(lineup(off.days)) === JSON.stringify(lineup(reconcileSlotDays(baseDays, offTree).days)),
    describeFocusSwap(off.changes) ?? '',
  )
  if (id === 'sk-muscle-up') {
    const p = pull3(r.days)
    check('Muscle-Up lands in משיכה 3', !!p?.exercises.some((e) => /High Pull/i.test(e.name)), text ?? '')
    const friday = r.days.find((d) => d.dayNumber === 6)
    const highPulls = friday?.sessions.flatMap((s) => s.exercises).filter((e) => /High Pull/i.test(e.name)).length ?? 0
    check('Friday has no duplicate High Pull-ups while Muscle-Up is focused', highPulls === 0, `${highPulls} on Friday`)
  }
}

// Rev 6 migration on a user list with custom order + saved weights.
const custom: Exercise[] = [
  {
    id: 'a',
    name: 'מתח בנים',
    sets: 3,
    reps: '6',
    defaultSets: [
      { setNumber: 1, weightKg: 25, reps: 6 },
      { setNumber: 2, weightKg: 20, reps: 6 },
      { setNumber: 3, weightKg: 15, reps: 6 },
    ],
  },
  { id: 'b', name: 'מתח קשת (Archer Pull-ups)', sets: 3, reps: '4-6 לכל צד' },
  { id: 'c', name: 'חתירה ביד אחת עם משקולת יד (Single-Arm Dumbbell Row)', sets: 3, reps: '8', defaultWeightKg: 18 },
]
const patched = patchPullListRev6(custom)
check('rev 6: Archer → weighted chin-up at the same index', patched.list[1]?.name === CHINUP_WEIGHTED_NAME && patched.list[1]?.id === 'b')
check('rev 6: מתח בנים keeps 25 / 20 / 15', JSON.stringify(patched.list[0]) === JSON.stringify(custom[0]))
check('rev 6: dumbbell row untouched', patched.list[2] === custom[2])
check('rev 6: idempotent', !patchPullListRev6(patched.list).changed)
check('rev 6: seed Pull 3 has the chin-up', block3SeedExercises('pull').some((e) => e.name === CHINUP_WEIGHTED_NAME))

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed')
process.exit(failures ? 1 : 0)
