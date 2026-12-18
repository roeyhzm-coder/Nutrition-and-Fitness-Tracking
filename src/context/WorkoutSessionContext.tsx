import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { onWindowResume, subscribeSharedSync } from '../lib/appStateSync'
import { useLocalStorage } from '../hooks/useLocalStorage'
import {
  buildSetsFromDefaults,
  canonicalExerciseKey,
  defaultSetAt,
  defaultsFromExercise,
  defaultsFromLoggedSets,
  exercisePatchFromDefaults,
  loggedSetsAreUnset,
  parseDefaultReps,
  resolveExerciseMetric,
  type ExerciseDefaultValues,
} from '../lib/exerciseDefaults'
import { withDefaultNote } from '../data/exerciseNotes'
import {
  withStoredNotes,
  type ExerciseDefaultsMap,
  type ExerciseDefaultsWriteResult,
} from '../lib/exerciseDefaultsStore'
import {
  reconcileWorkoutExercises,
  resolveExerciseDefaults,
  type ExerciseDefaultsContext,
} from '../lib/exerciseDefaultsResolve'
import type {
  ActiveWorkout,
  Exercise,
  ExerciseMetric,
  LoggedExercise,
  LoggedSet,
  WorkoutDay,
  WorkoutLog,
} from '../lib/types'
import { dayAllExercises, localDateKey, toLoggedAt, uid } from '../lib/types'
import {
  dayLineupWithSkills,
  focusSkillItems,
  injectSkillExercises,
  SKILL_EXERCISE_PREFIX,
  skillKindOfName,
} from '../lib/skillWorkout'
import {
  deleteRemoteWorkoutLog,
  deriveBlockNumber,
  mergeWorkoutLogs,
  pullWorkoutLogs,
  pushWorkoutLogs,
} from '../lib/workoutHistory'
import type { WorkoutMeta } from '../lib/coach'
import { resolveExerciseAlias } from '../lib/exerciseAliases'
import { isSupabaseConfigured } from '../lib/supabase'
import { isMiniSession } from '../lib/trainingSequence'
import { programBlockNumber } from '../lib/blocks'
import { useAppData } from './AppDataContext'

type WorkoutSessionValue = {
  activeWorkout: ActiveWorkout | null
  trackerOpen: boolean
  openTracker: () => void
  minimizeTracker: () => void
  /** Starts a scheduled day, or reopens the workout already in progress. */
  startWorkout: (day: WorkoutDay) => void
  /** Start any workout (template / other day's plan) regardless of today's slot. */
  startFlexibleWorkout: (source: FlexibleWorkoutSource) => void
  setPerformedOn: (date: string) => void
  setEstimatedCalories: (calories: number | null) => void
  updateSet: (exIndex: number, setIndex: number, patch: Partial<LoggedSet>) => void
  setExerciseDone: (exIndex: number, done: boolean) => void
  addSet: (exIndex: number) => void
  /** Removes a set; always keeps at least one set. */
  removeSet: (exIndex: number, setIndex: number) => void
  /**
   * Switch an exercise between counting reps and seconds. Updates the active
   * workout immediately and persists the metric onto the exercise's saved
   * defaults (keeping its saved sets / kg / values).
   */
  setExerciseMetric: (
    exIndex: number,
    metric: ExerciseMetric,
  ) => Promise<ExerciseDefaultsWriteResult>
  /** Persist current sets, kg, reps/seconds and metric as the exercise's defaults (Supabase). */
  saveAsDefaults: (exIndex: number) => Promise<ExerciseDefaultsWriteResult>
  /**
   * Save an exercise's notes: updates the active workout immediately, then
   * persists by exercise name (Supabase + every program / template copy).
   */
  saveExerciseNote: (exIndex: number, notes: string) => Promise<ExerciseDefaultsWriteResult>
  /**
   * Reorder active-workout exercises by id list. Logged sets / weights / timers
   * stay attached to each exercise (reorder only).
   */
  reorderActiveExercises: (orderedExerciseIds: string[]) => void
  /** Move one exercise (with all its logged sets) from `from` to `to` by index. */
  moveActiveExercise: (from: number, to: number) => void
  /**
   * Exercise Library swap inside the open workout: the exercise at `exIndex`
   * becomes `next` at the same position, hydrated through the defaults
   * priority. Its id is kept so the plan lineup still lines up with it
   * ("לאימון זה"); a plan swap realigns it to the new plan copy.
   */
  replaceActiveExercise: (exIndex: number, next: Omit<Exercise, 'id'>) => void
  /** Minimum version: only the first exercises are shown; the log is marked as such. */
  finishWorkout: (extras?: WorkoutExtras) => WorkoutLog | null
  cancelWorkout: () => void
  workoutLogs: WorkoutLog[]
  deleteWorkoutLog: (id: string) => void
}

/** Optional quick answer when a workout is saved: its real length, when the timer is meaningless. */
export type WorkoutExtras = Partial<Pick<WorkoutMeta, 'durationMin'>>

export type FlexibleWorkoutSource = {
  name: string
  exercises: Exercise[]
  dayId?: string
  dayNumber?: number
  estimatedCalories?: number | null
}

const WorkoutSessionContext = createContext<WorkoutSessionValue | null>(null)

function loggedExerciseDefaults(ex: LoggedExercise): ExerciseDefaultValues {
  return defaultsFromExercise({
    sets: ex.targetSets,
    reps: ex.targetReps,
    weight: ex.targetWeight,
    defaultWeightKg: ex.defaultWeightKg,
    defaultReps: ex.defaultReps,
    defaultSets: ex.defaultSets,
    metric: ex.defaultMetric,
  })
}

/** Exercise-shaped view of a logged exercise, for resolving stored defaults by name. */
function loggedAsExercise(logged: LoggedExercise): Exercise {
  return {
    id: logged.exerciseId,
    name: logged.name,
    sets: logged.targetSets,
    reps: logged.targetReps,
    weight: logged.targetWeight,
    defaultWeightKg: logged.defaultWeightKg,
    defaultReps: logged.defaultReps,
    defaultSets: logged.defaultSets,
    metric: logged.defaultMetric,
    notes: logged.notes,
    ...(logged.fixedPrescription ? { fixedPrescription: true } : {}),
  }
}

/** Completing a set fills blanks from that set's default, then the previous set. */
function completeSet(ex: LoggedExercise, index: number, sets = ex.sets): LoggedSet {
  const set = sets[index]
  const perSet = defaultSetAt(loggedExerciseDefaults(ex), index)
  const targetReps =
    perSet.reps ??
    (ex.defaultReps != null && Number.isFinite(ex.defaultReps)
      ? ex.defaultReps
      : parseDefaultReps(ex.targetReps))
  return {
    ...set,
    done: true,
    weightKg:
      set.weightKg ??
      perSet.weightKg ??
      sets[index - 1]?.weightKg ??
      ex.defaultWeightKg ??
      null,
    reps: set.reps ?? targetReps,
  }
}

function updateLoggedExercise(
  workout: ActiveWorkout,
  exIndex: number,
  fn: (ex: LoggedExercise) => LoggedExercise,
): ActiveWorkout {
  return {
    ...workout,
    exercises: workout.exercises.map((ex, i) => (i === exIndex ? fn(ex) : ex)),
  }
}

/**
 * Patch the exercise by identity. Async results (save as default, metric)
 * must never land on whatever exercise now sits at the old index.
 */
function updateLoggedExerciseById(
  workout: ActiveWorkout,
  exerciseId: string,
  fn: (ex: LoggedExercise) => LoggedExercise,
): ActiveWorkout {
  return {
    ...workout,
    exercises: workout.exercises.map((ex) => (ex.exerciseId === exerciseId ? fn(ex) : ex)),
  }
}

function workoutLabel(day: WorkoutDay) {
  return day.sessions.map((s) => s.name).join(' + ') || day.focus || day.title
}

function findProgramExercise(
  days: WorkoutDay[] | undefined,
  dayId: string,
  exerciseId: string,
): Exercise | undefined {
  const day = days?.find((d) => d.id === dayId)
  if (!day) return undefined
  return dayAllExercises(day).find((e) => e.id === exerciseId)
}

function loggedTargetsFromDefaults(
  defaults: ExerciseDefaultValues,
): Pick<
  LoggedExercise,
  | 'targetSets'
  | 'targetReps'
  | 'targetWeight'
  | 'defaultWeightKg'
  | 'defaultReps'
  | 'defaultSets'
> {
  const patch = exercisePatchFromDefaults(defaults)
  return {
    targetSets: patch.sets,
    targetReps: patch.reps,
    targetWeight: patch.weight,
    defaultWeightKg: patch.defaultWeightKg ?? null,
    defaultReps: patch.defaultReps ?? null,
    defaultSets: patch.defaultSets,
  }
}

/** Live program copy (else the logged snapshot) with its seeded / saved note. */
function sourceExercise(
  logged: LoggedExercise,
  programEx: Exercise | undefined,
  stored: ExerciseDefaultsMap,
): Exercise {
  return withStoredNotes(withDefaultNote(programEx ?? loggedAsExercise(logged)), stored)
}

/** Keep the logged exercise's notes in step with the newest saved / program note. */
function refreshLoggedNotes(
  logged: LoggedExercise,
  programEx: Exercise | undefined,
  stored: ExerciseDefaultsMap,
): LoggedExercise {
  const source = sourceExercise(logged, programEx, stored)
  return (source.notes ?? '') === (logged.notes ?? '')
    ? logged
    : { ...logged, notes: source.notes }
}

function applyDefaultsIfUnset(
  logged: LoggedExercise,
  programEx: Exercise | undefined,
  ctx: ExerciseDefaultsContext,
): LoggedExercise {
  if (!loggedSetsAreUnset(logged.sets)) return logged
  const resolved = resolveExerciseDefaults(sourceExercise(logged, programEx, ctx.stored), ctx)
  const defaults = defaultsFromExercise(resolved.exercise)
  return {
    ...logged,
    ...loggedTargetsFromDefaults(defaults),
    metric: resolved.metric,
    defaultMetric: resolved.metric,
    sets: buildSetsFromDefaults(defaults),
  }
}

/** Fresh logged exercise hydrated through the strict defaults priority. */
function hydrateLoggedExercise(ex: Exercise, ctx: ExerciseDefaultsContext): LoggedExercise {
  const resolved = resolveExerciseDefaults(withStoredNotes(withDefaultNote(ex), ctx.stored), ctx)
  return seedLoggedExercise(resolved.exercise, resolved.metric)
}

function seedLoggedExercise(ex: Exercise, metric = resolveExerciseMetric(ex)): LoggedExercise {
  const defaults = defaultsFromExercise(ex)
  return {
    exerciseId: ex.id,
    name: ex.name,
    targetSets: defaults.sets,
    targetReps: ex.reps,
    targetWeight: ex.weight,
    defaultWeightKg: defaults.weightKg,
    defaultReps: defaults.reps,
    defaultSets: defaults.defaultSets,
    metric,
    defaultMetric: metric,
    rest: ex.rest,
    imageUrl: ex.imageUrl,
    mediaUrl: ex.mediaUrl,
    notes: ex.notes,
    ...(ex.fixedPrescription ? { fixedPrescription: true } : {}),
    sets: buildSetsFromDefaults(defaults),
  }
}

const ACTIVE_WORKOUT_KEY = 'tn.activeWorkout.v1'

function readStoredWorkout(): ActiveWorkout | null {
  try {
    const raw = localStorage.getItem(ACTIVE_WORKOUT_KEY)
    return raw == null ? null : (JSON.parse(raw) as ActiveWorkout | null)
  } catch {
    return null
  }
}

/** Written in the same call as the edit: leaving the screen or reloading never loses it. */
function writeStoredWorkout(workout: ActiveWorkout | null): void {
  try {
    localStorage.setItem(ACTIVE_WORKOUT_KEY, JSON.stringify(workout))
  } catch (err) {
    console.error('[WorkoutSession] could not persist the active workout', err)
  }
}

/** The plan exercises of the session, in its order (Skill Tree extras are not plan rows). */
function sessionLineup(workout: ActiveWorkout): Exercise[] {
  return workout.exercises
    .filter((ex) => !ex.exerciseId.startsWith(SKILL_EXERCISE_PREFIX))
    .map((ex) => ({
      ...loggedAsExercise(ex),
      ...(ex.rest ? { rest: ex.rest } : {}),
      ...(ex.imageUrl ? { imageUrl: ex.imageUrl } : {}),
      ...(ex.mediaUrl ? { mediaUrl: ex.mediaUrl } : {}),
      ...(ex.defaultMetric ? { metric: ex.defaultMetric } : {}),
    }))
}

export function WorkoutSessionProvider({ children }: { children: ReactNode }) {
  const {
    activeProgram,
    addSetLog,
    setConsistencyDayMark,
    exerciseDefaults,
    persistExerciseDefaults,
    persistExerciseNote,
    skillTree,
    coach,
    updateCoach,
    updateExercise,
    reportSyncError,
    saveWorkoutLineup,
  } = useAppData()
  const [activeWorkout, setActiveWorkoutState] = useState<ActiveWorkout | null>(readStoredWorkout)
  // Latest workout, also between an edit and its render: async actions and
  // back-to-back edits always build on the newest lineup.
  const activeWorkoutRef = useRef<ActiveWorkout | null>(activeWorkout)
  const setActiveWorkout = useCallback(
    (update: ActiveWorkout | null | ((prev: ActiveWorkout | null) => ActiveWorkout | null)) => {
      const prev = activeWorkoutRef.current
      const next = typeof update === 'function' ? update(prev) : update
      if (next === prev) return
      activeWorkoutRef.current = next
      writeStoredWorkout(next)
      setActiveWorkoutState(next)
    },
    [],
  )
  /** The day's plan session(s) and template take the session's lineup (no-op when they match). */
  const syncPlanLineup = useCallback(
    (workout: ActiveWorkout) => {
      saveWorkoutLineup({
        programId: workout.programId,
        dayId: workout.linkedDayId ?? null,
        workoutName: workout.workoutName,
        exercises: sessionLineup(workout),
      })
    },
    [saveWorkoutLineup],
  )
  /** A user edit of the lineup: saved in the session at once, then in the plan. */
  const editLineup = useCallback(
    (fn: (prev: ActiveWorkout) => ActiveWorkout) => {
      const prev = activeWorkoutRef.current
      if (!prev) return
      const changed = fn(prev)
      if (changed === prev) return
      const next = { ...changed, lineupEditedAt: new Date().toISOString() }
      setActiveWorkout(next)
      syncPlanLineup(next)
    },
    [setActiveWorkout, syncPlanLineup],
  )
  const [storedLogs, setWorkoutLogs] = useLocalStorage<WorkoutLog[]>('tn.workoutLogs.v1', [])
  // Approved name merges are applied on read: the stored logs stay untouched, so a merge can be undone.
  const workoutLogs = useMemo(
    () =>
      storedLogs
        .filter((log) => !coach.deletedLogs[log.id])
        .map((log) =>
          log.exercises.some((ex) => resolveExerciseAlias(ex.name) !== ex.name)
            ? {
                ...log,
                exercises: log.exercises.map((ex) => ({ ...ex, name: resolveExerciseAlias(ex.name) })),
              }
            : log,
        ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storedLogs, coach.merges, coach.deletedLogs],
  )
  const deletedLogsRef = useRef(coach.deletedLogs)
  deletedLogsRef.current = coach.deletedLogs
  /** Upload logs and say so when the cloud refuses them (they stay on the device and retry). */
  const uploadLogs = useCallback(
    async (logs: WorkoutLog[]) => {
      if (!isSupabaseConfigured) return
      if (!(await pushWorkoutLogs(logs))) {
        reportSyncError('האימון נשמר במכשיר, אבל השמירה בענן נכשלה. ננסה שוב בפתיחה הבאה.')
      }
    },
    [reportSyncError],
  )
  const [trackerOpen, setTrackerOpen] = useState(false)
  const activeWorkoutId = activeWorkout?.id
  const programDays = activeProgram?.days

  useEffect(() => {
    let cancelled = false
    const hydrateLogs = async () => {
      const remote = await pullWorkoutLogs()
      if (cancelled || !remote) return
      setWorkoutLogs((local) => {
        const { merged, localOnly } = mergeWorkoutLogs(
          local,
          remote,
          new Set(Object.keys(deletedLogsRef.current)),
        )
        if (localOnly.length) void uploadLogs(localOnly)
        return merged
      })
    }
    void hydrateLogs()
    const stopRealtime = subscribeSharedSync(() => {
      void hydrateLogs()
    }, 'workout-logs')
    const stopResume = onWindowResume(() => {
      void hydrateLogs()
    })
    return () => {
      cancelled = true
      stopRealtime()
      stopResume()
    }
  }, [setWorkoutLogs, uploadLogs])

  useEffect(() => {
    if (!activeWorkoutId) return
    setActiveWorkout((prev) => {
      if (!prev || prev.id !== activeWorkoutId) return prev
      const ctx: ExerciseDefaultsContext = {
        blockId: prev.programId,
        stored: exerciseDefaults,
        logs: workoutLogs,
      }
      // Day's template switched (e.g. דחיפה → משיכה): drop the old lineup's
      // uncommitted sets and hydrate the new exercises by their own keys.
      const linkedDay = prev.linkedDayId
        ? programDays?.find((d) => d.id === prev.linkedDayId)
        : undefined
      // Once the user reordered or swapped, the session's lineup is the plan:
      // a plan copy that differs (an older cloud copy, another device) never
      // rebuilds it; finishing the workout writes the lineup to the plan again.
      const lineup =
        linkedDay && !linkedDay.isRest && !prev.lineupEditedAt ? dayLineupWithSkills(linkedDay, skillTree) : []
      const reconciled = lineup.length
        ? reconcileWorkoutExercises(prev.exercises, lineup, (ex) => hydrateLoggedExercise(ex, ctx))
        : null
      // A stage completed mid-workout leaves the lineup, but its logged sets stay.
      const keptSkill = reconciled
        ? prev.exercises.filter(
            (l) =>
              l.exerciseId.startsWith(SKILL_EXERCISE_PREFIX) &&
              l.sets.some((s) => s.done) &&
              !reconciled.some((r) => r.exerciseId === l.exerciseId),
          )
        : []
      // So do the done sets of any exercise the plan no longer holds (edited or migrated mid-workout).
      const keptDone = reconciled
        ? prev.exercises.filter(
            (l) =>
              !l.exerciseId.startsWith(SKILL_EXERCISE_PREFIX) &&
              l.sets.some((s) => s.done) &&
              !reconciled.some(
                (r) => r.exerciseId === l.exerciseId || canonicalExerciseKey(r.name) === canonicalExerciseKey(l.name),
              ),
          )
        : []
      const realigned = reconciled ? [...keptSkill, ...reconciled, ...keptDone] : null
      const base = realigned
        ? { ...prev, workoutName: workoutLabel(linkedDay!), exercises: realigned }
        : prev

      let changed = !!realigned
      const exercises = base.exercises.map((logged) => {
        const planEx = findProgramExercise(programDays, prev.dayId, logged.exerciseId)
        // A "לאימון זה" library swap keeps the plan id under a different
        // exercise: never read the plan copy's notes / defaults into it.
        const programEx =
          planEx && canonicalExerciseKey(planEx.name) === canonicalExerciseKey(logged.name)
            ? planEx
            : undefined
        const next = refreshLoggedNotes(
          applyDefaultsIfUnset(logged, programEx, ctx),
          programEx,
          exerciseDefaults,
        )
        if (next !== logged) changed = true
        return next
      })
      return changed ? { ...base, exercises } : prev
    })
  }, [activeWorkoutId, programDays, exerciseDefaults, workoutLogs, skillTree, setActiveWorkout])

  const startFlexibleWorkout = useCallback(
    (source: FlexibleWorkoutSource) => {
      setTrackerOpen(true)
      if (activeWorkout) return
      if (!source.exercises.length || !activeProgram) return
      const today = localDateKey()
      const calories =
        source.estimatedCalories != null && Number.isFinite(source.estimatedCalories)
          ? Math.max(0, Math.round(source.estimatedCalories))
          : null
      const ctx: ExerciseDefaultsContext = {
        blockId: activeProgram.id,
        stored: exerciseDefaults,
        logs: workoutLogs,
      }

      // Prefer the latest program copy (callers may pass a stale day snapshot),
      // then hydrate each exercise by canonical key: block default → global
      // default → last logged session → seed.
      const lineup = injectSkillExercises(
        source.exercises,
        focusSkillItems(skillTree, skillKindOfName(source.name)),
      )
      const exercises = lineup.map((ex) => {
        const live = source.dayId
          ? (findProgramExercise(activeProgram.days, source.dayId, ex.id) ?? ex)
          : ex
        return hydrateLoggedExercise(live, ctx)
      })

      setActiveWorkout({
        id: uid(),
        programId: activeProgram.id,
        programName: activeProgram.name,
        blockNumber: programBlockNumber(activeProgram),
        dayId: source.dayId || activeProgram.days[0]?.id || '',
        dayNumber: source.dayNumber || 1,
        workoutName: source.name,
        startedAt: new Date().toISOString(),
        performedOn: today,
        estimatedCalories: calories,
        exercises,
        ...(source.dayId ? { linkedDayId: source.dayId } : {}),
      })
    },
    [activeWorkout, activeProgram, exerciseDefaults, workoutLogs, skillTree, setActiveWorkout],
  )

  const startWorkout = useCallback(
    (day: WorkoutDay) => {
      startFlexibleWorkout({
        name: workoutLabel(day),
        exercises: dayAllExercises(day),
        dayId: day.id,
        dayNumber: day.dayNumber,
        estimatedCalories: day.sessions.reduce(
          (sum, session) => sum + (session.estimatedCalories ?? 0),
          0,
        ) || null,
      })
    },
    [startFlexibleWorkout],
  )

  const setPerformedOn = useCallback(
    (date: string) => {
      setActiveWorkout((prev) => (prev ? { ...prev, performedOn: date } : prev))
    },
    [setActiveWorkout],
  )

  const setEstimatedCalories = useCallback(
    (calories: number | null) => {
      setActiveWorkout((prev) =>
        prev ? { ...prev, estimatedCalories: calories } : prev,
      )
    },
    [setActiveWorkout],
  )

  const updateSet = useCallback(
    (exIndex: number, setIndex: number, patch: Partial<LoggedSet>) => {
      setActiveWorkout((prev) =>
        prev
          ? updateLoggedExercise(prev, exIndex, (ex) => {
              const sets = ex.sets.map((s, i) => (i === setIndex ? { ...s, ...patch } : s))
              if (patch.done) sets[setIndex] = completeSet(ex, setIndex, sets)
              return { ...ex, sets }
            })
          : prev,
      )
    },
    [setActiveWorkout],
  )

  const setExerciseDone = useCallback(
    (exIndex: number, done: boolean) => {
      setActiveWorkout((prev) =>
        prev
          ? updateLoggedExercise(prev, exIndex, (ex) => {
              if (!done) return { ...ex, sets: ex.sets.map((s) => ({ ...s, done: false })) }
              const sets = [...ex.sets]
              sets.forEach((_, i) => {
                sets[i] = completeSet(ex, i, sets)
              })
              return { ...ex, sets }
            })
          : prev,
      )
    },
    [setActiveWorkout],
  )

  const addSet = useCallback(
    (exIndex: number) => {
      setActiveWorkout((prev) =>
        prev
          ? updateLoggedExercise(prev, exIndex, (ex) => {
              const last = ex.sets.at(-1)
              const extra = defaultSetAt(loggedExerciseDefaults(ex), ex.sets.length)
              return {
                ...ex,
                sets: [
                  ...ex.sets,
                  {
                    weightKg: last?.weightKg ?? extra.weightKg ?? ex.defaultWeightKg ?? null,
                    reps: last?.reps ?? extra.reps ?? ex.defaultReps ?? null,
                    done: false,
                    rpe: null,
                  },
                ],
              }
            })
          : prev,
      )
    },
    [setActiveWorkout],
  )

  const reorderActiveExercises = useCallback(
    (orderedExerciseIds: string[]) => {
      editLineup((prev) => {
        const byId = new Map(prev.exercises.map((ex) => [ex.exerciseId, ex]))
        const next: LoggedExercise[] = []
        const seen = new Set<string>()
        for (const id of orderedExerciseIds) {
          const ex = byId.get(id)
          if (!ex || seen.has(id)) continue
          next.push(ex)
          seen.add(id)
        }
        for (const ex of prev.exercises) {
          if (!seen.has(ex.exerciseId)) next.push(ex)
        }
        if (next.every((ex, i) => ex.exerciseId === prev.exercises[i]?.exerciseId)) return prev
        return { ...prev, exercises: next }
      })
    },
    [editLineup],
  )

  const moveActiveExercise = useCallback(
    (from: number, to: number) => {
      editLineup((prev) => {
        const count = prev.exercises.length
        if (from === to || from < 0 || to < 0 || from >= count || to >= count) return prev
        const exercises = [...prev.exercises]
        const [moved] = exercises.splice(from, 1)
        exercises.splice(to, 0, moved!)
        return { ...prev, exercises }
      })
    },
    [editLineup],
  )

  const replaceActiveExercise = useCallback(
    (exIndex: number, next: Omit<Exercise, 'id'>) => {
      editLineup((prev) => {
        const old = prev.exercises[exIndex]
        if (!old) return prev
        const ctx: ExerciseDefaultsContext = {
          blockId: prev.programId,
          stored: exerciseDefaults,
          logs: workoutLogs,
        }
        // Same id: the plan row at this place becomes the new exercise (see workoutLineup).
        const logged = hydrateLoggedExercise({ ...next, id: old.exerciseId }, ctx)
        return {
          ...prev,
          exercises: prev.exercises.map((ex, i) => (i === exIndex ? logged : ex)),
        }
      })
    },
    [exerciseDefaults, workoutLogs, editLineup],
  )

  const removeSet = useCallback(
    (exIndex: number, setIndex: number) => {
      setActiveWorkout((prev) =>
        prev
          ? updateLoggedExercise(prev, exIndex, (ex) => {
              if (ex.sets.length <= 1) return ex
              const nextIndex = Math.min(Math.max(setIndex, 0), ex.sets.length - 1)
              return {
                ...ex,
                sets: ex.sets.filter((_, i) => i !== nextIndex),
              }
            })
          : prev,
      )
    },
    [setActiveWorkout],
  )

  /** Functional update of one logged exercise (by identity) that also refreshes the ref. */
  const patchLoggedExercise = useCallback(
    (exerciseId: string, fn: (ex: LoggedExercise) => LoggedExercise) => {
      setActiveWorkout((prev) => {
        if (!prev) return prev
        return updateLoggedExerciseById(prev, exerciseId, fn)
      })
    },
    [setActiveWorkout],
  )

  const setExerciseMetric = useCallback(
    async (exIndex: number, metric: ExerciseMetric): Promise<ExerciseDefaultsWriteResult> => {
      const workout = activeWorkoutRef.current
      const logged = workout?.exercises[exIndex]
      if (!workout || !logged) return { ok: false, error: 'התרגיל לא נמצא באימון הפעיל' }

      patchLoggedExercise(logged.exerciseId, (ex) => ({ ...ex, metric }))
      if (logged.defaultMetric === metric) return { ok: true }

      // Same saved sets / kg / values — only the unit changes.
      const defaults: ExerciseDefaultValues = { ...loggedExerciseDefaults(logged), metric }
      const result = await persistExerciseDefaults(logged.name, defaults, {
        blockId: workout.programId,
      })
      if (!result.ok) return result

      const targets = loggedTargetsFromDefaults(defaults)
      patchLoggedExercise(logged.exerciseId, (current) => ({
        ...current,
        ...targets,
        defaultMetric: metric,
      }))
      return result
    },
    [patchLoggedExercise, persistExerciseDefaults],
  )

  const saveAsDefaults = useCallback(
    async (exIndex: number): Promise<ExerciseDefaultsWriteResult> => {
      const workout = activeWorkoutRef.current
      const logged = workout?.exercises[exIndex]
      if (!workout || !logged) return { ok: false, error: 'התרגיל לא נמצא באימון הפעיל' }

      // Every set's own weight + reps/seconds, saved for this block and globally.
      const metric = logged.metric ?? resolveExerciseMetric(loggedAsExercise(logged))
      const defaults = defaultsFromLoggedSets(logged.sets, metric)
      let result: ExerciseDefaultsWriteResult = { ok: true }
      if (logged.fixedPrescription) {
        // A copy with its own numbers: save them on this plan row only.
        updateExercise(workout.dayId, logged.exerciseId, { ...exercisePatchFromDefaults(defaults), metric })
      } else {
        result = await persistExerciseDefaults(logged.name, defaults, { blockId: workout.programId })
      }
      if (!result.ok) return result

      const targets = loggedTargetsFromDefaults(defaults)
      patchLoggedExercise(logged.exerciseId, (current) => ({
        ...current,
        ...targets,
        metric,
        defaultMetric: metric,
      }))
      return result
    },
    [patchLoggedExercise, persistExerciseDefaults, updateExercise],
  )

  const saveExerciseNote = useCallback(
    async (exIndex: number, notes: string): Promise<ExerciseDefaultsWriteResult> => {
      const logged = activeWorkoutRef.current?.exercises[exIndex]
      if (!logged) return { ok: false, error: 'התרגיל לא נמצא באימון הפעיל' }
      const trimmed = notes.trim()
      // Every copy of this exercise in the session shares the name-keyed note.
      setActiveWorkout((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          exercises: prev.exercises.map((ex) =>
            ex.name === logged.name ? { ...ex, notes: trimmed || undefined } : ex,
          ),
        }
      })
      return persistExerciseNote(logged.name, trimmed)
    },
    [persistExerciseNote, setActiveWorkout],
  )

  const finishWorkout = useCallback((extras: WorkoutExtras = {}) => {
    if (!activeWorkout) return null
    const completedAt = new Date().toISOString()
    const exercises = activeWorkout.exercises
      .map((ex) => ({
        ...ex,
        sets: ex.sets
          .filter((s) => s.done)
          .map((s) => ({
            weightKg: s.weightKg,
            reps: s.reps,
            done: true,
            rpe: s.rpe ?? null,
          })),
      }))
      .filter((ex) => ex.sets.length > 0)
    if (!exercises.length) return null

    // The plan keeps the lineup this workout ended with (also if a pull replaced it meanwhile).
    if (activeWorkout.lineupEditedAt) syncPlanLineup(activeWorkout)
    const performedOn = activeWorkout.performedOn || localDateKey()
    const { linkedDayId, lineupEditedAt: _edited, ...session } = activeWorkout
    void linkedDayId
    const log: WorkoutLog = {
      ...session,
      blockNumber:
        activeWorkout.blockNumber ??
        deriveBlockNumber(activeWorkout.programId, activeWorkout.programName),
      completedAt,
      performedOn,
      estimatedCalories: activeWorkout.estimatedCalories ?? null,
      exercises,
    }
    setWorkoutLogs((prev) => [...prev, log])
    void uploadLogs([log])
    const meta: WorkoutMeta = {
      minimal: false,
      jointPain: null,
      jointArea: '',
      durationMin: extras.durationMin ?? null,
      updatedAt: completedAt,
    }
    if (meta.durationMin != null) {
      updateCoach((prev) => ({ ...prev, workoutMeta: { ...prev.workoutMeta, [log.id]: meta } }))
    }
    setActiveWorkout(null)
    setTrackerOpen(false)
    // Rest-day mini-sessions are logged, but never count toward the weekly target.
    if (isMiniSession(activeWorkout.workoutName)) return log
    const loggedAt = toLoggedAt(performedOn)
    for (const ex of exercises) {
      for (const set of ex.sets) {
        addSetLog({
          exerciseId: ex.exerciseId,
          exerciseName: ex.name,
          dayId: activeWorkout.dayId,
          weightKg: set.weightKg ?? 0,
          reps: set.reps ?? 0,
          rpe: set.rpe ?? 0,
          loggedAt,
        })
      }
    }
    setConsistencyDayMark(performedOn, {
      done: true,
      workoutId: activeWorkout.dayId,
      workoutName: activeWorkout.workoutName,
    })
    return log
  }, [
    activeWorkout,
    addSetLog,
    setActiveWorkout,
    setConsistencyDayMark,
    setWorkoutLogs,
    syncPlanLineup,
    updateCoach,
    uploadLogs,
  ])

  const cancelWorkout = useCallback(() => {
    setActiveWorkout(null)
    setTrackerOpen(false)
  }, [setActiveWorkout])

  const deleteWorkoutLog = useCallback(
    (id: string) => {
      setWorkoutLogs((prev) => prev.filter((l) => l.id !== id))
      // Tombstone first: another device that still holds the log never re-uploads it.
      updateCoach((prev) => ({
        ...prev,
        deletedLogs: { ...prev.deletedLogs, [id]: { updatedAt: new Date().toISOString() } },
      }))
      void deleteRemoteWorkoutLog(id)
    },
    [setWorkoutLogs, updateCoach],
  )

  const value = useMemo(
    () => ({
      activeWorkout,
      trackerOpen: trackerOpen && !!activeWorkout,
      openTracker: () => setTrackerOpen(true),
      minimizeTracker: () => setTrackerOpen(false),
      startWorkout,
      startFlexibleWorkout,
      setPerformedOn,
      setEstimatedCalories,
      updateSet,
      setExerciseDone,
      addSet,
      removeSet,
      setExerciseMetric,
      saveAsDefaults,
      saveExerciseNote,
      reorderActiveExercises,
      moveActiveExercise,
      replaceActiveExercise,
      finishWorkout,
      cancelWorkout,
      workoutLogs,
      deleteWorkoutLog,
    }),
    [
      activeWorkout,
      trackerOpen,
      startWorkout,
      startFlexibleWorkout,
      setPerformedOn,
      setEstimatedCalories,
      updateSet,
      setExerciseDone,
      addSet,
      removeSet,
      setExerciseMetric,
      saveAsDefaults,
      saveExerciseNote,
      reorderActiveExercises,
      moveActiveExercise,
      replaceActiveExercise,
      finishWorkout,
      cancelWorkout,
      workoutLogs,
      deleteWorkoutLog,
    ],
  )

  return (
    <WorkoutSessionContext.Provider value={value}>
      {children}
    </WorkoutSessionContext.Provider>
  )
}

export function useWorkoutSession() {
  const ctx = useContext(WorkoutSessionContext)
  if (!ctx) throw new Error('useWorkoutSession must be used within WorkoutSessionProvider')
  return ctx
}
