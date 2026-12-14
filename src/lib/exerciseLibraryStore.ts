/**
 * The user's own Exercise Library entries ("+ הוסף תרגיל חדש למאגר").
 *
 * Stored locally (EXERCISE_LIBRARY_STORAGE_KEY) and synced inside the
 * `consistency_day_marks` JSON under EXERCISE_LIBRARY_PAYLOAD_KEY (no Supabase
 * table / migration), per-entry last-write-wins on `updatedAt`; a deleted
 * entry stays as a tombstone so another device cannot resurrect it.
 */
import {
  LEGACY_CATEGORY_GROUP,
  LIBRARY_EQUIPMENT,
  MUSCLE_GROUP_DEFAULT_LABEL,
  MUSCLE_GROUP_META,
  toLibraryExercise,
  type LibraryEquipment,
  type LibraryExercise,
  type MuscleGroup,
} from '../data/exerciseLibrary'
import type { EffortTag } from './types'
import { uid } from './types'
export { EXERCISE_LIBRARY_PAYLOAD_KEY } from './weeklyConsistency'

export const EXERCISE_LIBRARY_STORAGE_KEY = 'tn.exerciseLibrary.v1'

export type CustomExerciseInput = {
  name: string
  englishName?: string
  muscleGroup: MuscleGroup
  muscleLabel: string
  equipment: LibraryEquipment
  defaultSets: number
  defaultReps: string
  defaultRest: string
  defaultWeight?: string
  defaultWeightKg?: number | null
  effortTag?: EffortTag
  cue?: string
}

export type CustomExerciseEntry = CustomExerciseInput & {
  id: string
  updatedAt: string
  deleted?: boolean
}

export type CustomExerciseState = Record<string, CustomExerciseEntry>

function groupOf(v: Record<string, unknown>): MuscleGroup | null {
  if (typeof v.muscleGroup === 'string' && v.muscleGroup in MUSCLE_GROUP_META) return v.muscleGroup as MuscleGroup
  // Entries saved before the taxonomy carried a coarse `category`.
  if (typeof v.category === 'string') return LEGACY_CATEGORY_GROUP[v.category] ?? null
  return null
}
const EFFORT = new Set<string>(['peak_strength', 'explosive', 'controlled_volume'])

function text(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

/** Drop malformed entries (remote JSON is untrusted). */
export function normalizeCustomExercises(raw: unknown): CustomExerciseState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: CustomExerciseState = {}
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue
    const v = value as Record<string, unknown>
    const updatedAt = typeof v.updatedAt === 'string' && !Number.isNaN(Date.parse(v.updatedAt)) ? v.updatedAt : null
    const name = text(v.name, 80)
    const muscleGroup = groupOf(v)
    if (!updatedAt || !name || !muscleGroup) continue
    const equipment = LIBRARY_EQUIPMENT.includes(v.equipment as LibraryEquipment)
      ? (v.equipment as LibraryEquipment)
      : 'משקל גוף'
    const sets = typeof v.defaultSets === 'number' && Number.isFinite(v.defaultSets) ? Math.min(10, Math.max(1, Math.round(v.defaultSets))) : 3
    const kg = typeof v.defaultWeightKg === 'number' && Number.isFinite(v.defaultWeightKg) ? v.defaultWeightKg : null
    out[id] = {
      id,
      name,
      ...(text(v.englishName, 80) ? { englishName: text(v.englishName, 80) } : {}),
      muscleGroup,
      muscleLabel: text(v.muscleLabel, 60) || MUSCLE_GROUP_DEFAULT_LABEL[muscleGroup],
      equipment,
      defaultSets: sets,
      defaultReps: text(v.defaultReps, 40) || '8-10',
      defaultRest: text(v.defaultRest, 40) || '2 דקות',
      ...(text(v.defaultWeight, 40) ? { defaultWeight: text(v.defaultWeight, 40) } : {}),
      ...(kg != null ? { defaultWeightKg: kg } : {}),
      ...(typeof v.effortTag === 'string' && EFFORT.has(v.effortTag) ? { effortTag: v.effortTag as EffortTag } : {}),
      ...(text(v.cue, 160) ? { cue: text(v.cue, 160) } : {}),
      updatedAt,
      ...(v.deleted === true ? { deleted: true } : {}),
    }
  }
  return out
}

/** Per-entry last-write-wins merge; returns `local` when nothing changes. */
export function mergeCustomExercises(local: CustomExerciseState, remote: CustomExerciseState): CustomExerciseState {
  let changed = false
  const next = { ...local }
  for (const [id, entry] of Object.entries(remote)) {
    const prev = next[id]
    if (!prev || entry.updatedAt > prev.updatedAt) {
      next[id] = entry
      changed = true
    }
  }
  return changed ? next : local
}

/** Pure add / edit. */
export function withCustomExercise(
  state: CustomExerciseState,
  input: CustomExerciseInput,
  id: string = `custom-${uid()}`,
  updatedAt = new Date().toISOString(),
): { state: CustomExerciseState; id: string } {
  const entry: CustomExerciseEntry = { ...input, name: input.name.trim(), id, updatedAt }
  return { state: { ...state, [id]: entry }, id }
}

/** Pure delete (tombstone). */
export function withoutCustomExercise(state: CustomExerciseState, id: string): CustomExerciseState {
  const prev = state[id]
  if (!prev || prev.deleted) return state
  const now = new Date().toISOString()
  const updatedAt = now > prev.updatedAt ? now : new Date(Date.parse(prev.updatedAt) + 1).toISOString()
  return { ...state, [id]: { ...prev, deleted: true, updatedAt } }
}

/** Live custom entries as library exercises (figure + posing derived from the name). */
export function customLibraryExercises(state: CustomExerciseState): LibraryExercise[] {
  return Object.values(state)
    .filter((e) => !e.deleted)
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
    .map(({ updatedAt: _u, deleted: _d, ...e }) => ({ ...toLibraryExercise(e), custom: true }))
}
