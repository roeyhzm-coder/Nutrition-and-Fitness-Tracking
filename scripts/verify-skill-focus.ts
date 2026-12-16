/**
 * Verifies the Skill Tree focus toggle on the five-workout sequence of Block 3:
 *  - the seeded state is real (Muscle-Up queued, handstand + wide split in focus);
 *  - never more than two tracks in focus, and the user's other track is not moved;
 *  - a focused track swaps 1 in / 1 out, idempotently, and leaves no trace when
 *    it leaves focus;
 *  - the heavy pull-up of Pull A is never replaced by a skill.
 *
 * Run: npm run verify:focus
 */
import {
  activateTier,
  createDefaultSkillTree,
  limitFocus,
  liveBranches,
  liveNodes,
  queueBranch,
  SKILL_FOCUS_LIMIT,
  type SkillTreeState,
} from '../src/lib/skillTree'
import { describeFocusSwap, reconcileSlotDays } from '../src/lib/skillSlots'
import { planSlotSwap } from '../src/lib/skillSlotSwap'
import { createDefaultMorningState } from '../src/lib/morningRoutine'
import { createOfficialPrograms, WALL_HSPU_NAME } from '../src/data/workouts'
import { sequenceDays } from '../src/lib/trainingSequence'
import type { WorkoutDay } from '../src/lib/types'

let failures = 0
function check(label: string, ok: boolean, detail = '') {
  if (!ok) failures += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`)
}

const namesOf = (d: WorkoutDay) => d.sessions.flatMap((s) => s.exercises.map((e) => e.name))
const lineup = (days: WorkoutDay[]) => JSON.stringify(days.map(namesOf))
const focusIds = (tree: SkillTreeState) => liveBranches(tree).filter((b) => b.status === 'active_focus').map((b) => b.id)

const program = createOfficialPrograms().find((p) => p.id === 'program-block-3')
if (!program) throw new Error('program-block-3 missing')

const baseTree = createDefaultSkillTree('2026-12-16')
check('focus = handstand + wide split', focusIds(baseTree).sort().join() === 'sk-handstand,sk-splits', focusIds(baseTree).join())
const stage = (id: string) => liveNodes(baseTree, id).find((n) => n.tierStatus === 'active')
check('handstand is on stage 4', stage('sk-handstand')?.order === 4, stage('sk-handstand')?.title)
const muscleUp = liveNodes(baseTree, 'sk-muscle-up')
check(
  'Muscle-Up: stage 1 mastered, the rest not, track queued',
  muscleUp[0]?.tierStatus === 'mastered' &&
    muscleUp.slice(1).every((n) => n.tierStatus !== 'mastered') &&
    baseTree.branches['sk-muscle-up']?.status === 'queued_next_block',
)

const baseDays = reconcileSlotDays(program.days, baseTree).days
check('the plan already matches the tree', lineup(baseDays) === lineup(program.days))
check('baseline reconcile is idempotent', reconcileSlotDays(baseDays, baseTree).changes.length === 0)
const [pullA] = sequenceDays(baseDays)
const heavyPull = namesOf(pullA!)[0]!
check('Full Chest-to-Wall HSPU opens both push workouts', sequenceDays(baseDays).filter((d) => namesOf(d)[0] === WALL_HSPU_NAME).length === 2)

for (const { id } of liveBranches(baseTree)) {
  const others = focusIds(baseTree).filter((b) => b !== id)
  // Free a place first, then bring this track into focus.
  let tree = queueBranch(others.slice(1).reduce((t, b) => queueBranch(t, b), baseTree), id)
  const before = reconcileSlotDays(baseDays, tree).days
  const target = liveNodes(tree, id).find((n) => n.tierStatus !== 'mastered')
  if (!target) continue
  tree = limitFocus(activateTier(tree, target.id, { slotsApplied: true }), id)
  const on = reconcileSlotDays(before, tree)
  check(`${id}: joins focus`, focusIds(tree).includes(id), describeFocusSwap(on.changes) ?? 'no workout slot')
  check(
    `${id}: 1 in / 1 out`,
    on.days.every((d, i) => Math.abs(namesOf(d).length - namesOf(before[i]!).length) <= (id === 'sk-splits' || id === 'sk-front-split' ? 1 : 0)),
  )
  check(`${id}: no duplicate names in a workout`, on.days.every((d) => new Set(namesOf(d)).size === namesOf(d).length))
  check(`${id}: idempotent`, reconcileSlotDays(on.days, tree).changes.length === 0)
  check(`${id}: Pull A keeps its heavy pull-up`, namesOf(sequenceDays(on.days)[0]!)[0] === heavyPull)
  const off = queueBranch(tree, id)
  check(
    `${id}: leaving focus restores the plan`,
    lineup(reconcileSlotDays(on.days, off).days) === lineup(reconcileSlotDays(baseDays, off).days),
  )
}

const third = liveNodes(baseTree, 'sk-planche').find((n) => n.tierStatus !== 'mastered')!
const full = limitFocus(activateTier(baseTree, third.id, { slotsApplied: true }), 'sk-planche')
check(
  `a third track waits in the queue (max ${SKILL_FOCUS_LIMIT})`,
  focusIds(full).sort().join() === focusIds(baseTree).sort().join(),
)

// A swap never proposes an exercise in place of itself.
const selfSwaps = Object.values(baseTree.nodes).flatMap((n) =>
  planSlotSwap(n.slots, baseDays, createDefaultMorningState())
    .filter((p) => p.mode !== 'prescription' && p.incoming.some((e) => p.outgoing.includes(e.name)))
    .map(() => n.title),
)
check('no 1:1 swap of an exercise with itself', !selfSwaps.length, selfSwaps.join(', '))

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed')
process.exit(failures ? 1 : 0)
