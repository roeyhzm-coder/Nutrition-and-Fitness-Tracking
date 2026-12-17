/**
 * Training blocks archive. Every block is a program in the synced plan list;
 * its weights are read from the workout logs, so nothing is stored twice.
 */

import { pickBestSet, strengthKey } from './blockStrength'
import { blockTimeline } from './blockCycle'
import { workoutPerformedOn } from './caloriesBurned'
import { defaultsFromExercise } from './exerciseDefaults'
import { resolveExerciseDefaults, type ExerciseDefaultsContext } from './exerciseDefaultsResolve'
import type { SkillTreeState } from './skillTree'
import { isMiniSession } from './trainingSequence'
import { dayAllExercises, uid, type DaySession, type Exercise, type WorkoutLog, type WorkoutProgram } from './types'
import { deriveBlockNumber } from './workoutHistory'
import { blockNumberInName, renumberWorkoutNames } from './workoutNames'

export function programBlockNumber(program: Pick<WorkoutProgram, 'id' | 'name' | 'block'>): number | null {
  return program.block?.number ?? deriveBlockNumber(program.id, program.name)
}

/** Block a workout belongs to: the number in its name, else the program it was started from. */
export function logBlockNumber(log: WorkoutLog): number | null {
  return blockNumberInName(log.workoutName) ?? log.blockNumber ?? deriveBlockNumber(log.programId, log.programName)
}

export type ExerciseRecord = {
  name: string
  last: { weightKg: number | null; reps: number }
  best: { weightKg: number | null; reps: number }
}

export type BlockSummary = {
  program: WorkoutProgram
  number: number | null
  name: string
  title: string
  active: boolean
  startDate: string | null
  endDate: string | null
  /** Workouts performed in the block. */
  workoutCount: number
  records: Map<string, ExerciseRecord>
}

/** Last weight and best set of every exercise, keyed by strengthKey. */
function exerciseRecords(logs: WorkoutLog[]): Map<string, ExerciseRecord> {
  const out = new Map<string, ExerciseRecord>()
  for (const log of logs) {
    for (const ex of log.exercises) {
      const top = pickBestSet(ex.sets)
      // A light copy (combined day) is not the exercise's working weight.
      if (!top || ex.fixedPrescription) continue
      const key = strengthKey(ex.name)
      const prev = out.get(key)
      const best = prev ? pickBestSet([{ ...prev.best, done: true }, { ...top, done: true }])! : top
      out.set(key, { name: ex.name, last: top, best })
    }
  }
  return out
}

/** Every block, newest first. */
export function summarizeBlocks(input: {
  programs: WorkoutProgram[]
  activeProgramId: string
  logs: WorkoutLog[]
  tree: SkillTreeState
}): BlockSummary[] {
  const ordered = input.logs
    .filter((l) => !isMiniSession(l.workoutName))
    .sort((a, b) => workoutPerformedOn(a).localeCompare(workoutPerformedOn(b)) || a.completedAt.localeCompare(b.completedAt))
  const timeline = blockTimeline(input.tree)
  return input.programs
    .map((program): BlockSummary => {
      const number = programBlockNumber(program)
      const active = program.id === input.activeProgramId
      const logs = ordered.filter((l) => (number != null ? logBlockNumber(l) === number : l.programId === program.id))
      const dates = logs.map(workoutPerformedOn)
      return {
        program,
        number,
        name: active ? timeline.label : program.name,
        title: active ? timeline.title : (program.block?.title ?? ''),
        active,
        startDate: active ? timeline.startDate : (program.block?.startDate ?? dates[0] ?? null),
        endDate: active ? timeline.endDate : (program.block?.endDate ?? dates.at(-1) ?? null),
        workoutCount: logs.length,
        records: exerciseRecords(logs),
      }
    })
    .sort((a, b) => Number(b.active) - Number(a.active) || (b.number ?? 0) - (a.number ?? 0))
}

/** Different workouts of a block (one that repeats in the week appears once). */
export function blockWorkouts(program: WorkoutProgram): DaySession[] {
  const seen = new Set<string>()
  const out: DaySession[] = []
  for (const day of program.days) {
    if (day.isRest) continue
    const sessions = day.exercises.length
      ? [...day.sessions, { id: `${day.id}-own`, name: day.focus || day.title, exercises: day.exercises }]
      : day.sessions
    for (const session of sessions) {
      const key = `${session.name.trim()}|${session.exercises.map((e) => e.name.trim()).join('|')}`
      if (seen.has(key) || !session.exercises.length) continue
      seen.add(key)
      out.push(session)
    }
  }
  return out
}

/** Exercises logged in the block that its plan no longer holds (swapped mid-block). */
export function recordsOutsidePlan(block: BlockSummary): ExerciseRecord[] {
  const planned = new Set(block.program.days.flatMap(dayAllExercises).map((e) => strengthKey(e.name)))
  return [...block.records].filter(([key]) => !planned.has(key)).map(([, record]) => record)
}

/** First free block number: above every block and every logged workout. */
export function nextBlockNumber(programs: WorkoutProgram[], logs: WorkoutLog[]): number {
  return Math.max(0, ...programs.map((p) => programBlockNumber(p) ?? 0), ...logs.map((l) => logBlockNumber(l) ?? 0)) + 1
}

/** The plan's sets and reps with the latest weights lifted in this exercise. */
function withLatestWeights(ex: Exercise, ctx: ExerciseDefaultsContext, at: string): Exercise {
  if (ex.fixedPrescription) return ex
  const own = defaultsFromExercise(ex)
  const latest = defaultsFromExercise(resolveExerciseDefaults({ ...ex, defaultsUpdatedAt: undefined }, ctx).exercise)
  const weights = latest.defaultSets.map((s) => s.weightKg)
  if (!weights.some((w) => w != null && w > 0)) return { ...ex, defaultsUpdatedAt: at }
  const defaultSets = own.defaultSets.map((s, i) => ({ ...s, weightKg: weights[Math.min(i, weights.length - 1)] ?? null }))
  return {
    ...ex,
    defaultSets,
    defaultWeightKg: defaultSets[0]?.weightKg ?? null,
    weight: `${defaultSets[0]?.weightKg ?? weights[0]} ק"ג`,
    defaultsUpdatedAt: at,
  }
}

/**
 * A copy of a block as a new one: fresh ids, workouts renumbered ("משיכה A4").
 * With `latest`, each exercise opens at the last weight lifted in it.
 */
export function copyAsNewBlock(
  source: WorkoutProgram,
  next: { id: string; number: number; title: string },
  latest?: Omit<ExerciseDefaultsContext, 'blockId'>,
): WorkoutProgram {
  const { id } = next
  const at = new Date().toISOString()
  const copy = (ex: Exercise): Exercise => {
    const fresh = { ...structuredClone(ex), id: uid() }
    return latest ? withLatestWeights(fresh, { ...latest, blockId: id }, at) : fresh
  }
  const names = renumberWorkoutNames(source.days.flatMap((d) => d.sessions.map((s) => s.name)), next.number)
  let index = 0
  const days = source.days.map((day) => ({
    ...day,
    id: uid(),
    // The library templates belong to the source block: the copy stands on its own.
    sessions: day.sessions.map((s) => ({
      ...s,
      id: uid(),
      name: names[index++]!,
      sourceTemplateId: null,
      exercises: s.exercises.map(copy),
    })),
    exercises: day.exercises.map(copy),
  }))
  return {
    id,
    name: `בלוק ${next.number}`,
    days,
    updatedAt: at,
    ...(source.planVersion != null ? { planVersion: source.planVersion } : {}),
    ...(source.rxRev != null ? { rxRev: source.rxRev } : {}),
    block: { number: next.number, title: next.title, startDate: null, endDate: null },
  }
}
