/**
 * An active workout's exercise lineup (order, swaps, additions, removals) is the
 * plan: every edit made inside the workout is written straight into the day's
 * session(s) of the program and into the library template it came from.
 *
 * Plan rows are matched by id (the active workout keeps the plan's ids, even
 * across a swap); template rows, which carry their own ids, by exercise name.
 * A row whose values did not change is returned as the same object, so a lineup
 * that already matches leaves the plan untouched (`changed: false`).
 */

import { canonicalExerciseKey } from './exerciseDefaults'
import type { DaySession, Exercise, WorkoutDay, WorkoutProgram, WorkoutTemplate } from './types'
import { uid } from './types'

export type WorkoutLineupInput = {
  programId: string
  /** Program day the workout was started from; null for a library / ad-hoc workout. */
  dayId: string | null
  workoutName: string
  /** The workout's plan exercises, in the order the user wants them (skill-tree extras left out). */
  exercises: Exercise[]
}

type Plan = { programs: WorkoutProgram[]; templates: WorkoutTemplate[] }

const sameRows = (a: readonly Exercise[], b: readonly Exercise[]) =>
  a.length === b.length && a.every((row, i) => row === b[i])

/** The plan's own row when it still is this exercise, else the workout's copy. */
function planRow(own: Exercise | undefined, ex: Exercise): Exercise {
  return own && canonicalExerciseKey(own.name) === canonicalExerciseKey(ex.name) ? own : ex
}

/** A template follows the lineup by name; rows it already holds keep their id and values. */
function templateRows(template: Exercise[], lineup: Exercise[]): Exercise[] {
  const pool = [...template]
  const next = lineup.map((ex) => {
    const at = pool.findIndex((row) => canonicalExerciseKey(row.name) === canonicalExerciseKey(ex.name))
    if (at >= 0) return pool.splice(at, 1)[0]!
    return { ...structuredClone(ex), id: uid() }
  })
  return sameRows(template, next) ? template : next
}

/** Spread the lineup over the day's sessions: each row stays in the session that held it. */
function dayWithLineup(day: WorkoutDay, lineup: Exercise[]): { day: WorkoutDay; sessions: DaySession[] } {
  const sessions = day.sessions ?? []
  const standalone = day.exercises ?? []
  const homes = sessions.map((s) => new Map(s.exercises.map((e) => [e.id, e])))
  const ownStandalone = new Map(standalone.map((e) => [e.id, e]))
  const buckets: Exercise[][] = sessions.map(() => [])
  const loose: Exercise[] = []
  let last = 0
  for (const ex of lineup) {
    const home = homes.findIndex((h) => h.has(ex.id))
    if (home >= 0) {
      buckets[home]!.push(planRow(homes[home]!.get(ex.id), ex))
      last = home
    } else if (ownStandalone.has(ex.id) || !sessions.length) {
      loose.push(planRow(ownStandalone.get(ex.id), ex))
    } else {
      // Added during the workout: it joins the session of the exercise before it.
      buckets[last]!.push(ex)
    }
  }
  const nextSessions = sessions.map((s, i) => (sameRows(s.exercises, buckets[i]!) ? s : { ...s, exercises: buckets[i]! }))
  const nextStandalone = sameRows(standalone, loose) ? standalone : loose
  const touched = nextSessions.some((s, i) => s !== sessions[i]) || nextStandalone !== standalone
  return {
    day: touched ? { ...day, sessions: nextSessions, exercises: nextStandalone } : day,
    sessions: nextSessions,
  }
}

export function applyWorkoutLineup(
  plan: Plan,
  input: WorkoutLineupInput,
  now = new Date().toISOString(),
): Plan & { changed: boolean } {
  const lineup = input.exercises
  if (!lineup.length) return { ...plan, changed: false }
  /** Template id (or, without one, the session name) → the lineup that template now follows. */
  const templateLineups: { templateId: string | null; name: string; rows: Exercise[] }[] = []
  let changed = false

  const programs = plan.programs.map((program) => {
    if (program.id !== input.programId || !input.dayId) return program
    let touched = false
    const days = program.days.map((day) => {
      if (day.id !== input.dayId) return day
      const next = dayWithLineup(day, lineup)
      for (const s of next.sessions) {
        templateLineups.push({ templateId: s.sourceTemplateId ?? null, name: s.name, rows: s.exercises })
      }
      if (next.day !== day) touched = true
      return next.day
    })
    if (!touched) return program
    changed = true
    return { ...program, days, updatedAt: now }
  })

  // A library / ad-hoc workout has no plan day: its template is found by name.
  if (!input.dayId) templateLineups.push({ templateId: null, name: input.workoutName, rows: lineup })

  const templates = plan.templates.map((template) => {
    const target =
      templateLineups.find((t) => t.templateId && t.templateId === template.id) ??
      templateLineups.find((t) => t.name.trim() === template.name.trim())
    if (!target) return template
    const exercises = templateRows(template.exercises, target.rows)
    if (exercises === template.exercises) return template
    changed = true
    return { ...template, exercises, updatedAt: now }
  })

  return { programs, templates, changed }
}
