/**
 * Designated 1-in / 1-out skill slots of the Block 3 plan.
 *
 * Every workout slot a skill track may own (target workout + role) has a
 * Block 3 default exercise. This pure, idempotent reconciler makes the plan
 * match the Skill Tree at all times:
 * - a track in active focus → its active stage's exercise sits in the slot,
 *   hydrated with that stage's exact per-set target;
 * - no focused track owns the slot → the slot holds its Block 3 default again.
 * The occupant is always replaced in place (never appended, never duplicated —
 * every other copy of a slot exercise in that workout is dropped). Because the
 * result is derived from the tree, focus changes, stage advances, undo, reset
 * and remote edits from another device all converge on the same plan.
 */

import { block3SeedExercises } from '../data/workouts'
import { isParalletteExercise } from './parallettes'
import { seedSkillNodes } from './skillTreeSeed'
import {
  liveBranches,
  liveNodes,
  matchesLink,
  type SkillSlotExercise,
  type SkillSlotRecipe,
  type SkillNode,
  type SkillSlotRole,
  type SkillTreeState,
} from './skillTree'
import type { Exercise, WorkoutDay, WorkoutTemplate } from './types'
import { uid } from './types'

type ProgramTarget = 'pull' | 'push' | 'combo'
export type SkillSlotKey = `${ProgramTarget}|${SkillSlotRole}`

type SlotDef = {
  key: SkillSlotKey
  target: ProgramTarget
  /** Alias of the Block 3 default exercise (null = appended finisher, no default). */
  defaultAlias: string | null
  /** Names an older plan may still hold in this slot (cleaned up in place). */
  legacy: string
}

const SLOT_DEFS: readonly SlotDef[] = [
  {
    key: 'pull|primary_strength_slot',
    target: 'pull',
    // Lives in Pull B only: Pull A keeps its own heavy pull-up (see slotAppliesTo).
    defaultAlias: 'מתח בסופינציה עם משקל',
    legacy: 'Uneven Chin-ups|מתח בנות עם משקל|Tuck Front Lever Rows|Tuck FL Rows|One-Arm Chin-Up Negatives|Full One-Arm Chin-Up',
  },
  { key: 'pull|accessory_core_slot', target: 'pull', defaultAlias: 'Windshield Wipers', legacy: 'Dragon Flag|Human Flag|Full L-Sit' },
  { key: 'combo|explosive_skill_slot', target: 'combo', defaultAlias: 'High Pull', legacy: 'Muscle-Up' },
  {
    key: 'push|primary_strength_slot',
    target: 'push',
    defaultAlias: 'Chest-to-Wall HSPU',
    legacy: 'Elevated Pike|Deficit Pike|Freestanding HSPU|Wall HSPU',
  },
  { key: 'push|horizontal_secondary_slot', target: 'push', defaultAlias: 'Pseudo Planche', legacy: 'Tuck Planche|Straddle Planche|Full Planche' },
  { key: 'push|legs_strength_slot', target: 'push', defaultAlias: 'סקוואט בולגרי', legacy: 'Pistol Squat|Shrimp Squat' },
  { key: 'push|mobility_finisher_slot', target: 'push', defaultAlias: null, legacy: 'סיומת גמישות לשפגאט' },
]

const TEMPLATE_TARGET: Record<string, ProgramTarget> = {
  'tpl-b3-pull': 'pull',
  'tpl-b3-push': 'push',
  'tpl-b3-pull-b': 'pull',
  'tpl-b3-push-b': 'push',
  'tpl-b3-combo': 'combo',
}

/**
 * Slots that live in one of the two pull / push workouts only, so a focused
 * stage always replaces one exercise and never adds a seventh. Pull A keeps its
 * heavy pronated pull-up; the core and horizontal-push defaults are in the A workouts.
 */
const SINGLE_WORKOUT_SLOTS: Partial<Record<SkillSlotKey, { excludes: string; name: RegExp }>> = {
  'pull|primary_strength_slot': { excludes: 'tpl-b3-pull', name: /משיכה\s*A/i },
  'pull|accessory_core_slot': { excludes: 'tpl-b3-pull-b', name: /משיכה\s*B/i },
  'push|horizontal_secondary_slot': { excludes: 'tpl-b3-push-b', name: /דחיפה.*B/i },
}

export function slotAppliesTo(key: SkillSlotKey | null, name: string, sourceTemplateId?: string | null): boolean {
  const rule = key ? SINGLE_WORKOUT_SLOTS[key] : undefined
  if (!rule) return true
  return sourceTemplateId ? sourceTemplateId !== rule.excludes : !rule.name.test(name)
}

export function slotKeyOf(slot: Pick<SkillSlotRecipe, 'target' | 'role'>): SkillSlotKey | null {
  const key = `${slot.target}|${slot.role}`
  return SLOT_DEFS.some((d) => d.key === key) ? (key as SkillSlotKey) : null
}

/** True when the reconciler owns this recipe (it must not be written by hand). */
export function isManagedSlot(slot: Pick<SkillSlotRecipe, 'target' | 'role'>): boolean {
  return slotKeyOf(slot) != null || slot.target === 'morningB'
}

/**
 * Slot of a seed stage comes from the seed itself, never from the synced copy:
 * an older bundle that doesn't know a role (e.g. legs_strength_slot) rewrites
 * it to a fallback role, and two slots claiming one exercise would swap it
 * back and forth forever.
 */
const SEED_SLOT_KEYS: ReadonlyMap<string, readonly (SkillSlotKey | null)[]> = new Map(
  seedSkillNodes().map((n) => [n.id, n.slots.map((s) => slotKeyOf(s))]),
)

function nodeSlotKey(node: SkillNode, slot: SkillSlotRecipe): SkillSlotKey | null {
  const seeded = SEED_SLOT_KEYS.get(node.id)
  if (!seeded) return slotKeyOf(slot)
  // A stage may own several slots (Muscle-Up: Pull 3 + Friday); match by position.
  const index = node.slots.indexOf(slot)
  return index >= 0 && index < seeded.length ? seeded[index]! : (seeded[0] ?? null)
}

function targetOfSession(name: string, sourceTemplateId?: string | null): ProgramTarget | null {
  if (sourceTemplateId && TEMPLATE_TARGET[sourceTemplateId]) return TEMPLATE_TARGET[sourceTemplateId]
  if (/משולב|combo/i.test(name)) return 'combo'
  if (/דחיפה|push/i.test(name)) return 'push'
  if (/משיכה|pull/i.test(name)) return 'pull'
  return null
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase('he') === b.trim().toLocaleLowerCase('he')
}

type Desired = {
  def: SlotDef
  /** Stage occupying the slot (node id), or null = the Block 3 default. */
  stageId: string | null
  exercise: SkillSlotExercise | Exercise | null
  /** Insert position when the slot is empty (index in the seed lineup). */
  index: number
}

function seedDefault(def: SlotDef): { exercise: Exercise | null; index: number } {
  const list = block3SeedExercises(def.key === 'pull|primary_strength_slot' ? 'pullB' : def.target)
  if (!def.defaultAlias) return { exercise: null, index: list.length }
  const index = list.findIndex((e) => matchesLink(e.name, def.defaultAlias!))
  return index < 0 ? { exercise: null, index: list.length } : { exercise: list[index]!, index }
}

/**
 * Every name that may sit in a slot: default + legacy + all tiers' recipes of
 * that slot — minus anything that is another slot's default, so two slots can
 * never claim the same exercise.
 */
function familyOf(def: SlotDef, tree: Pick<SkillTreeState, 'nodes'>): string {
  const names = new Set<string>()
  if (def.defaultAlias) names.add(def.defaultAlias)
  for (const n of def.legacy.split('|')) if (n.trim()) names.add(n.trim())
  for (const node of Object.values(tree.nodes)) {
    if (node.deleted) continue
    for (const slot of node.slots) {
      if (nodeSlotKey(node, slot) !== def.key) continue
      for (const e of slot.exercises) if (e.name.trim()) names.add(e.name.trim())
    }
  }
  const foreign = SLOT_DEFS.filter((d) => d.key !== def.key && d.target === def.target && d.defaultAlias)
  return [...names]
    .filter((name) => name === def.defaultAlias || !foreign.some((d) => matchesLink(name, d.defaultAlias!)))
    .join('|')
}

const SEED_NODE_MAP: Pick<SkillTreeState, 'nodes'> = {
  nodes: Object.fromEntries(seedSkillNodes().map((n) => [n.id, n])),
}

/**
 * Live `replaces` chain of a managed program slot (default + legacy + every
 * seed tier's exercise of that slot), so a swap preview always finds the
 * current occupant (e.g. Wall HSPU שלילי) even when a synced node still
 * carries an older single alias such as "Elevated Pike". Null = not managed.
 */
export function managedSlotReplaces(slot: Pick<SkillSlotRecipe, 'target' | 'role'>): string | null {
  const key = slotKeyOf(slot)
  const def = key ? SLOT_DEFS.find((d) => d.key === key) : undefined
  return def ? familyOf(def, SEED_NODE_MAP) : null
}

/** The exercise each slot must hold for the current tree. */
function desiredSlots(tree: SkillTreeState): Desired[] {
  const focused = liveBranches(tree).filter((b) => b.status === 'active_focus')
  return SLOT_DEFS.map((def) => {
    for (const branch of focused) {
      const node = liveNodes(tree, branch.id).find((n) => n.tierStatus === 'active')
      const slot = node?.slots.find((s) => nodeSlotKey(node, s) === def.key)
      const exercise = slot?.exercises[0]
      if (node && exercise) {
        return { def, stageId: node.id, exercise, index: seedDefault(def).index }
      }
    }
    const seed = seedDefault(def)
    return { def, stageId: null, exercise: seed.exercise, index: seed.index }
  })
}

function firstNumber(text: string): number | null {
  const m = text.match(/\d+(?:\.\d+)?/)
  return m ? Number(m[0]) : null
}

function isSeedExercise(e: SkillSlotExercise | Exercise): e is Exercise {
  return 'id' in e
}

/** Playable plan exercise for a slot, hydrated with the exact per-set target. */
function buildExercise(want: Desired, keepId: string | null, at: string): Exercise {
  const src = want.exercise!
  if (isSeedExercise(src)) {
    // Slot default coming back (track left focus): keep the seed's own stamp so
    // the user's saved defaults for it (e.g. chin-ups 25 / 20 / 15) overlay it.
    const { skillStageId: _drop, ...seed } = structuredClone(src)
    return { ...seed, id: keepId ?? uid() }
  }
  const metric = /שני|sec/i.test(src.reps) ? 'seconds' : 'reps'
  const fallbackReps = firstNumber(src.reps)
  const perSet =
    src.perSet?.length
      ? src.perSet
      : fallbackReps != null
        ? Array.from({ length: src.sets }, () => ({ weightKg: null, reps: fallbackReps }))
        : []
  const first = perSet[0]
  return {
    id: keepId ?? uid(),
    name: src.name.trim(),
    sets: perSet.length || src.sets,
    reps: src.reps,
    ...(src.rest && src.rest !== '—' ? { rest: src.rest } : {}),
    weight: src.weight || 'משקל גוף',
    ...(src.notes ? { notes: src.notes } : {}),
    metric,
    ...(first
      ? {
          defaultWeightKg: first.weightKg,
          defaultReps: first.reps,
          defaultSets: perSet.map((s, i) => ({ setNumber: i + 1, weightKg: s.weightKg, reps: s.reps })),
          defaultsUpdatedAt: at,
        }
      : {}),
    skillStageId: want.stageId!,
  }
}

export type SlotChange = { out: string | null; in: string | null; target: ProgramTarget }

/** Reconcile one workout's exercise list. Returns the same array when nothing changes. */
export function reconcileSlotList(
  list: Exercise[],
  target: ProgramTarget,
  tree: SkillTreeState,
  at = new Date().toISOString(),
  workout: { name: string; templateId?: string | null } = { name: '' },
): { list: Exercise[]; changes: SlotChange[]; placed: Exercise[] } {
  let next = list
  const changes: SlotChange[] = []
  const placed: Exercise[] = []
  for (const want of desiredSlots(tree)) {
    if (want.def.target !== target || !slotAppliesTo(want.def.key, workout.name, workout.templateId)) continue
    const family = familyOf(want.def, tree)
    // Locate by skillStageId / canonical name / role family — never by a fixed array index,
    // so a user's custom exercise order is preserved across auto-advances.
    const inFamily = next.filter(
      (e) =>
        (want.stageId != null && e.skillStageId === want.stageId) ||
        // Out of focus only the tree's own rows are cleaned up: an exercise the
        // user swapped in stays, even when a skill stage has the same name.
        (matchesLink(e.name, family) &&
          (want.stageId != null || !!e.skillStageId || !want.exercise || sameName(e.name, want.exercise.name))),
    )
    // A parallette variation ("Deficit Wall HSPU") next to the slot's own exercise is
    // an exercise the user chose. Alone, it is what stands in the slot.
    const own = inFamily.filter((e) => e.skillStageId || !isParalletteExercise(e.name))
    const occupants = own.length ? own : inFamily.slice(0, 1)
    // Slot back on its Block 3 default but the user swapped that default out
    // (Exercise Library "החלף"): their choice stands; nothing is re-inserted.
    if (want.stageId == null && !occupants.length) continue
    if (!want.exercise) {
      if (!occupants.length) continue
      next = next.filter((e) => !occupants.includes(e))
      changes.push({ out: occupants[0]!.name, in: null, target })
      continue
    }
    const current =
      occupants.find((e) => want.stageId != null && e.skillStageId === want.stageId) ??
      occupants.find((e) => sameName(e.name, want.exercise!.name)) ??
      occupants[0] ??
      null
    const fits =
      !!current &&
      sameName(current.name, want.exercise.name) &&
      (current.skillStageId ?? null) === want.stageId
    if (fits && occupants.length === 1) continue
    const incoming = fits
      ? current!
      : buildExercise(
          want,
          current && sameName(current.name, want.exercise.name) ? current.id : null,
          at,
        )
    if (!fits) placed.push(incoming)
    if (current) {
      const at0 = next.indexOf(current)
      next = next
        .map((e, i) => (i === at0 ? incoming : e))
        .filter((e) => e === incoming || !occupants.includes(e))
    } else {
      // Prefer the seed slot's relative home only when the slot is empty.
      const index = Math.min(want.index, next.length)
      next = [...next.slice(0, index), incoming, ...next.slice(index)]
    }
    changes.push({ out: current && !fits ? current.name : null, in: fits ? null : incoming.name, target })
  }
  return { list: changes.length ? next : list, changes, placed }
}

/**
 * Changes that are safe to write: the result must be a fixed point (a second
 * pass changes nothing). Anything else is a conflict in the data — skip it
 * instead of rewriting the plan (and Supabase) in a loop.
 */
export function stableSlotDays(
  days: WorkoutDay[],
  tree: SkillTreeState,
  at = new Date().toISOString(),
): ReturnType<typeof reconcileSlotDays> {
  const first = reconcileSlotDays(days, tree, at)
  if (!first.changes.length) return first
  if (reconcileSlotDays(first.days, tree, at).changes.length) {
    console.warn('[skillSlots] unstable slot reconcile skipped', first.changes)
    return { days, changes: [], placed: [] }
  }
  return first
}

/** Reconcile every Block 3 session of the weekly plan (pure). */
export function reconcileSlotDays(
  days: WorkoutDay[],
  tree: SkillTreeState,
  at = new Date().toISOString(),
): { days: WorkoutDay[]; changes: SlotChange[]; placed: Exercise[] } {
  const changes: SlotChange[] = []
  const placed: Exercise[] = []
  let touched = false
  const next = days.map((day) => {
    if (day.isRest || !(day.sessions ?? []).length) return day
    let dayTouched = false
    const sessions = day.sessions.map((s) => {
      const target = targetOfSession(s.name, s.sourceTemplateId)
      if (!target) return s
      const r = reconcileSlotList(s.exercises, target, tree, at, { name: s.name, templateId: s.sourceTemplateId })
      if (!r.changes.length) return s
      changes.push(...r.changes)
      placed.push(...r.placed)
      dayTouched = true
      return { ...s, exercises: r.list }
    })
    if (!dayTouched) return day
    touched = true
    return { ...day, sessions }
  })
  return { days: touched ? next : days, changes, placed }
}

/** Reconcile the Block 3 library templates (pure). */
export function reconcileSlotTemplates(
  templates: WorkoutTemplate[],
  tree: SkillTreeState,
  at = new Date().toISOString(),
): { templates: WorkoutTemplate[]; changed: boolean } {
  let changed = false
  const next = templates.map((t) => {
    const target = TEMPLATE_TARGET[t.id]
    if (!target) return t
    const workout = { name: t.name, templateId: t.id }
    const r = reconcileSlotList(t.exercises, target, tree, at, workout)
    if (!r.changes.length) return t
    // Fixed-point guard (see stableSlotDays).
    if (reconcileSlotList(r.list, target, tree, at, workout).changes.length) return t
    changed = true
    return { ...t, exercises: r.list, updatedAt: at }
  })
  return { templates: changed ? next : templates, changed }
}

const TARGET_LABELS: Record<ProgramTarget, string> = {
  pull: 'משיכה',
  push: 'דחיפה ורגליים',
  combo: 'משולב',
}

/**
 * Focus-toggle toast: `ב"משיכה 3" הוחלף "Y" ב-"X"`, one clause per distinct
 * swap (a same-name swap reads as a new stage target).
 */
export function describeFocusSwap(changes: SlotChange[]): string | null {
  const seen = new Set<string>()
  const lines: string[] = []
  for (const c of changes) {
    const key = `${c.target}|${c.out}|${c.in}`
    if (seen.has(key) || (!c.in && !c.out)) continue
    seen.add(key)
    const where = TARGET_LABELS[c.target]
    if (c.in && c.out) {
      lines.push(
        c.in === c.out
          ? `ב"${where}" שינוי מרשם ל"${c.in}"`
          : `ב"${where}" הוחלף "${c.out}" ב-"${c.in}"`,
      )
    } else if (c.in) {
      lines.push(`ב"${where}" נוסף "${c.in}"`)
    } else {
      lines.push(`מ"${where}" הוסר "${c.out}"`)
    }
  }
  return lines.length ? lines.join(' · ') : null
}

/** Toast text ("X נכנס במקום Y באימון משיכה 3"); one line per distinct swap. */
export function describeSlotChanges(changes: SlotChange[]): string | null {
  const seen = new Set<string>()
  const lines: string[] = []
  for (const c of changes) {
    const key = `${c.target}|${c.out}|${c.in}`
    if (seen.has(key) || (!c.in && !c.out)) continue
    seen.add(key)
    const where = TARGET_LABELS[c.target]
    lines.push(
      c.in && c.in === c.out
        ? `שינוי מרשם: ${c.in} (${where})`
        : c.in && c.out
        ? `${c.in} נכנס במקום ${c.out} (${where})`
        : c.in
          ? `${c.in} נכנס ל${where}`
          : `${c.out} הוסר מ${where}`,
    )
  }
  return lines.length ? `${lines.join(' · ')}.` : null
}
