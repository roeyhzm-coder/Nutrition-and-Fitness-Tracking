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
import {
  createDefaultPrograms,
  applySeedWeightLogs,
  DEFAULT_GOAL,
  DEFAULT_PHASE,
  DEFAULT_PHASE_MACROS,
  DEFAULT_PROFILE,
  loadPresetMeals,
  mergeSavedMeals,
  seedSavedMealsIfEmpty,
  CATALOG_SEED_KEY,
  PLAN_SEED_KEY,
  PLAN_SEED_VERSION,
  isStaleBulkMacros,
  isPreviousBulkDefault,
  DEFAULT_MACRO_BULK,
  isStaleMasterPlanGoal,
  normalizeMacroPresets,
} from '../data/defaults'
import {
  createHistoryEntry,
  deleteRemotePhaseHistory,
  pullPhaseHistory,
  pushPhaseHistory,
  sortHistory,
  summarizePhase,
} from '../lib/phaseHistory'
import {
  deleteRemoteRoutine,
  normalizeRoutine,
  pullRoutines,
  pushRoutines,
  sortRoutines,
  toggleCompletedDate,
} from '../lib/routines'
import {
  mergeFocusTracks,
  newFocusTrack,
  seedFocusTracksIfEmpty,
  normalizeFocusTrack,
  sortFocusTracks,
} from '../lib/focusTracks'
import { DEFAULT_FOOD_CATEGORIES, replaceLiveRecipes } from '../data/recipes'
import {
  BLOCK3_RX_REV,
  DEFAULT_ACTIVE_PROGRAM_ID,
  OFFICIAL_PLAN_VERSION,
  applyBlock3Prescription,
  block3PrescribedExercises,
  ensureOfficialPlan,
  backfillProgramMedia,
  isStalePlan,
  officialBlockForProgram,
  officialDayFor,
  replaceSingleLegWallSitInPlan,
  withDefaultBlockActive,
} from '../data/workouts'
import { useLocalStorage } from '../hooks/useLocalStorage'
import {
  onWindowResume,
  countNewById,
  isMobileClient,
  pullAppState,
  pushAppState,
  shouldKeepLocalList,
  subscribeSharedSync,
  unionById,
  type SyncedAppState,
} from '../lib/appStateSync'
import {
  applyRecipeRealtimeChange,
  extractRecipeCategories,
  fetchRecipesFromSupabase,
  subscribeRecipesRealtime,
} from '../lib/recipesApi'
import { applyEditsToCloud, saveSyncBase, hasSyncBase, hasUnsyncedEdits, isOwnCloudVersion, rememberCloudVersion, setUnsyncedEdits } from '../lib/unsyncedEdits'
import { isCloudEmpty } from '../lib/appStateSync'
import { addRestoredToRemote, clearImportPending, isImportPending } from '../lib/backup'
import { uploadCustomIsraeliFoods } from '../lib/israeliFoods'
import { explainSyncError } from '../lib/syncCheck'
import { isRecipeBookConfigured } from '../lib/recipeBookSupabase'
import {
  pullBodyMeasurements,
  pushBodyMeasurements,
  sortBodyMeasurements,
  unionBodyMeasurements,
  type BodyMeasurement,
} from '../lib/bodyMeasurements'
import { AI_CHECKIN_INTERVAL_DAYS, daysBetween, latestDateKey, readLastAiExportAt, shiftDateKey } from '../lib/aiCheckin'
import { blockTimeline } from '../lib/blockCycle'
import { copyAsNewBlock, programBlockNumber } from '../lib/blocks'

/**
 * A 56-day AI interval stamped on / after this time is treated as a deliberate
 * user override. Earlier stamps (legacy default) migrate once to 28 days.
 */
const AI_INTERVAL_OVERRIDE_FLOOR = '2026-12-04T00:00:00.000Z'
import { hydrateServingPresets } from '../lib/servingPresets'
import {
  blockExerciseKey,
  canonicalExerciseKey,
  defaultsFromExercise,
  resolveExerciseMetric,
  type ExerciseDefaultValues,
} from '../lib/exerciseDefaults'
import {
  applyExerciseNotesToPrograms,
  applyExerciseNotesToTemplates,
  applyStoredDefaultsToPrograms,
  applyStoredDefaultsToTemplates,
  exerciseDefaultsKey,
  mergeExerciseDefaults,
  pullExerciseDefaults,
  pushExerciseDefaults,
  pushExerciseNotes,
  rekeyExerciseDefaults,
  storedDefaultsFromValues,
  storedNotesRow,
  type ExerciseDefaultsMap,
  type ExerciseDefaultsWriteResult,
} from '../lib/exerciseDefaultsStore'
import { isSupabaseConfigured } from '../lib/supabase'
import type {
  ActivityLog,
  Exercise,
  FocusTrack,
  FoodCategory,
  FoodLogEntry,
  GoalSettings,
  LifestyleEntry,
  LifestyleLogs,
  MacroTargets,
  Phase,
  PhaseHistoryEntry,
  PhaseMacroPresets,
  Recipe,
  Routine,
  SavedMeal,
  SetLog,
  UserProfile,
  WeightEntry,
  DayPlan,
  WorkoutDay,
  WorkoutLog,
  WorkoutProgram,
  WorkoutTemplate,
} from '../lib/types'
import { weightEntryDateKey } from '../lib/weightLog'
import {
  dayAllExercises,
  normalizeGoal,
  normalizeProfile,
  normalizeWorkoutDay,
  normalizeWorkoutProgram,
  localDateKey,
  toLoggedAt,
  uid,
} from '../lib/types'
import {
  marksForWeekCount,
  parseWeekStartDay,
  WEEK_START_STORAGE_KEY,
  mergeWeekNotes,
  WEEK_NOTE_MAX_LENGTH,
  type ConsistencyDayAssignment,
  type ConsistencyDayMarks,
  type ConsistencyWeekNotes,
  type WeekStartDay,
} from '../lib/weeklyConsistency'
import {
  completionsForWeekCount,
  createDefaultMorningState,
  defaultMorningRoutine,
  mergeMorningState,
  MORNING_STORAGE_KEY,
  normalizeMorningState,
  type MorningRoutineDef,
  type MorningRoutineId,
  type EveningItem,
  type EveningItemId,
  type MorningRoutineState,
} from '../lib/morningRoutine'
import {
  createDefaultSkillTree,
  mergeSkillTree,
  normalizeSkillTree,
  SKILL_TREE_STORAGE_KEY,
  type SkillTreeState,
  stampScheduledStages,
} from '../lib/skillTree'
import { reconcileSlotTemplates, stableSlotDays } from '../lib/skillSlots'
import { swapExerciseInList } from '../lib/exerciseSwap'
import {
  EXERCISE_LIBRARY_STORAGE_KEY,
  mergeCustomExercises,
  normalizeCustomExercises,
  withCustomExercise,
  withoutCustomExercise,
  type CustomExerciseInput,
  type CustomExerciseState,
} from '../lib/exerciseLibraryStore'
import {
  BODY_LOG_STORAGE_KEY,
  bodyLogHistory as deriveBodyLogHistory,
  foldBodyMeasurements,
  latestBodyStats,
  mergeBodyLog,
  normalizeBodyLog,
  type BodyLogEntry,
  type BodyLogState,
  type LatestBodyStats,
} from '../lib/bodyLog'
import {
  COACH_STORAGE_KEY,
  createDefaultCoach,
  importLocalOnlyData,
  mergeCoach,
  normalizeCoach,
  type CoachState,
  CYCLE_NAME,
  CYCLE_NEXT_STEP,
  cyclePhase,
} from '../lib/coach'
import { sevenDayAverage } from '../lib/weightAnalytics'
import { resolveExerciseAlias, setApprovedMerges } from '../lib/exerciseAliases'

type RecipesSyncStatus = 'idle' | 'loading' | 'synced' | 'error'

type AppDataContextValue = {
  phase: Phase
  goal: GoalSettings
  setGoal: (goal: GoalSettings) => void
  /** @deprecated alias of goal */
  process: GoalSettings
  setProcess: (settings: GoalSettings) => void
  macroPresets: PhaseMacroPresets
  setMacroPresets: (presets: PhaseMacroPresets) => void
  macroTargets: MacroTargets
  setMacroTargets: (targets: MacroTargets) => void
  setLogs: SetLog[]
  consistencyDayMarks: ConsistencyDayMarks
  toggleConsistencyDay: (date: string) => void
  setConsistencyDayMark: (date: string, mark: ConsistencyDayAssignment) => void
  setWeekConsistencyCount: (weekStart: Date, count: number) => void
  consistencyWeekNotes: ConsistencyWeekNotes
  /** Save (or clear, with empty text) the note stored under a week-start date key. */
  setWeekNote: (noteKey: string, text: string) => void
  /** Morning micro-routine (definitions, daily completions, notes, AI cycle). */
  morningRoutine: MorningRoutineState
  /** Mark a day done with routine A/B, or clear it with `null`. */
  setMorningCompletion: (date: string, routine: MorningRoutineId | null) => void
  /** Evening forearms reminder: mark / unmark a date (synced with the morning payload). */
  setEveningForearmsDone: (date: string, done: boolean) => void
  /** Edit an evening forearms item (name / prescription / cue / A·B days). */
  updateEveningItem: (
    id: EveningItemId,
    patch: Partial<Pick<EveningItem, 'name' | 'prescription' | 'cue' | 'dayType'>>,
  ) => void
  setMorningWeekCount: (
    weekStart: Date,
    count: number,
    fallbackRoutine: MorningRoutineId,
  ) => void
  setMorningWeekNote: (noteKey: string, text: string) => void
  updateMorningRoutine: (
    id: MorningRoutineId,
    patch: Partial<Omit<MorningRoutineDef, 'id' | 'updatedAt'>>,
  ) => void
  resetMorningRoutine: (id: MorningRoutineId) => void
  setMorningAiReview: (intervalDays: number, lastReviewAt: string) => void
  /** Skill tree: master goals + milestone nodes (progress derived from logs). */
  skillTree: SkillTreeState
  /** Apply a pure edit (see lib/skillTree upsert/delete/move helpers). */
  updateSkillTree: (fn: (prev: SkillTreeState) => SkillTreeState) => void
  /** Monthly body-fat & circumference log (stored entries incl. tombstones). */
  bodyLog: BodyLogState
  /** Chronological history: stored + legacy weigh-in readings + block seeds. */
  bodyLogHistory: BodyLogEntry[]
  /** Latest body fat / waist from the monthly log (single source for all cards + export). */
  latestBody: LatestBodyStats
  updateBodyLog: (fn: (prev: BodyLogState) => BodyLogState) => void
  /** Goal definition, cycle, habits, sequence choices, workout extras, photos. */
  coach: CoachState
  /** Apply a pure edit to the coaching state (synced, per-entry last-write-wins). */
  updateCoach: (fn: (prev: CoachState) => CoachState) => void
  /** First day of the week (0 = Sunday), synced across devices. */
  weekStartsOn: WeekStartDay
  setWeekStartsOn: (day: WeekStartDay) => void
  /** Show a sync failure of data that lives outside the app-state blob. */
  reportSyncError: (message: string) => void
  weightLogs: WeightEntry[]
  bodyMeasurements: BodyMeasurement[]
  importBodyMeasurementsHistory: (rows: BodyMeasurement[]) => number
  foodLogs: FoodLogEntry[]
  routines: Routine[]
  addRoutine: (
    input: Omit<Routine, 'id' | 'createdAt' | 'completedDates'>,
  ) => Routine
  updateRoutine: (
    id: string,
    patch: Partial<Omit<Routine, 'id' | 'createdAt' | 'completedDates'>>,
  ) => void
  deleteRoutine: (id: string) => void
  toggleRoutineDate: (id: string, date: string) => void
  focusTracks: FocusTrack[]
  addFocusTrack: (
    input: Omit<FocusTrack, 'id' | 'createdAt' | 'completedDates' | 'archivedAt'> & {
      archivedAt?: string | null
    },
  ) => FocusTrack
  updateFocusTrack: (id: string, patch: Partial<Omit<FocusTrack, 'id' | 'createdAt'>>) => void
  deleteFocusTrack: (id: string) => void
  toggleFocusTrackDate: (id: string, date: string) => void
  foodCategories: FoodCategory[]
  workoutPrograms: WorkoutProgram[]
  activeProgramId: string
  activeProgram: WorkoutProgram | null
  /**
   * Closes the active block into the archive (as it is now) and opens a copy of
   * `sourceId` as the active one. With `logs`, it starts from the latest weights.
   */
  openBlock: (input: { sourceId: string; number: number; title: string; startDate: string; logs?: WorkoutLog[] }) => void
  /** Edit a finished block. */
  updateProgram: (id: string, update: (program: WorkoutProgram) => WorkoutProgram) => void
  /** Delete a finished block. The active block and the workout history are never deleted. */
  deleteProgram: (id: string) => void
  workoutDays: WorkoutDay[]
  setWorkoutDays: (days: WorkoutDay[]) => void
  updateWorkoutDay: (dayId: string, patch: Partial<WorkoutDay>) => void
  addExercise: (
    dayId: string,
    exercise: Omit<Exercise, 'id'>,
    sessionId?: string | null,
  ) => void
  updateExercise: (
    dayId: string,
    exerciseId: string,
    patch: Partial<Exercise>,
  ) => void
  /** Saved per-exercise defaults (Supabase `exercise_defaults`), keyed by name. */
  exerciseDefaults: ExerciseDefaultsMap
  /**
   * Persist defaults for an exercise name: upserts its `exercise_defaults` row,
   * mirrors it onto every matching exercise in programs + library templates,
   * and flushes the app-state blob.
   */
  persistExerciseDefaults: (
    exerciseName: string,
    values: ExerciseDefaultValues,
    opts?: { blockId?: string | null },
  ) => Promise<ExerciseDefaultsWriteResult>
  /**
   * Save the notes for an exercise name: upserts the note columns of its
   * `exercise_defaults` row, mirrors the note onto every matching exercise in
   * programs + library templates, and flushes the app-state blob.
   */
  persistExerciseNote: (
    exerciseName: string,
    notes: string,
  ) => Promise<ExerciseDefaultsWriteResult>
  /** Force an immediate cloud flush of the current app snapshot. */
  flushCloudNow: (reason?: string) => Promise<boolean>
  deleteExercise: (dayId: string, exerciseId: string) => void
  removeDaySession: (dayId: string, sessionId: string) => void
  workoutTemplates: WorkoutTemplate[]
  addWorkoutTemplate: (
    template: Omit<WorkoutTemplate, 'id' | 'updatedAt'>,
  ) => string
  updateWorkoutTemplate: (
    id: string,
    patch: Partial<Pick<WorkoutTemplate, 'name' | 'exercises' | 'estimatedCalories'>>,
  ) => void
  /**
   * Permanently save a new exercise order onto the matching library template
   * and the active block's sessions with the same workout name / sourceTemplateId.
   */
  saveWorkoutExerciseOrder: (input: {
    workoutName: string
    sourceTemplateId?: string | null
    orderedNames: string[]
  }) => void
  /**
   * 1-tap Exercise Library swap: replace `oldName` IN PLACE (same index) in
   * every session of this workout (all weekdays of the active program) and
   * its library template. Returns how many lists changed; 0 = nothing
   * matched or the new exercise is already in the workout.
   */
  swapPlanExercise: (input: {
    workoutName: string
    sourceTemplateId?: string | null
    oldName: string
    next: Omit<Exercise, 'id'>
    /**
     * Two-way swap memory: the outgoing exercise's current values, saved as
     * its defaults (global + this block) in the same write, so swapping back
     * later restores them exactly.
     */
    snapshot?: ExerciseDefaultValues
    /** Keep the replaced row's id (active workout: the open session stays aligned in place). */
    keepId?: boolean
  }) => { replaced: number; duplicate: boolean }
  /** The user's own Exercise Library entries (synced with the app state). */
  customExercises: CustomExerciseState
  /** Add (no id) or edit a custom library exercise; returns its id. */
  saveCustomExercise: (input: CustomExerciseInput, id?: string) => string
  deleteCustomExercise: (id: string) => void
  deleteWorkoutTemplate: (id: string) => void
  /** Replace the day's workout with a library template. */
  assignTemplateToDay: (
    dayId: string,
    templateId: string,
    exercisesOverride?: Exercise[],
  ) => void
  /** Append a library template as an extra session on the day. */
  attachTemplateToDay: (
    dayId: string,
    templateId: string,
    exercisesOverride?: Exercise[],
  ) => void
  saveDayAsTemplate: (dayId: string, name: string) => void
  /** Set a weekday to a library workout, rest, or empty. */
  setDayPlan: (dayId: string, plan: DayPlan) => void
  /** Restore this weekday to the original official weekly plan. */
  resetDayToOfficialPlan: (dayId: string) => void
  savedMeals: SavedMeal[]
  addSavedMeal: (meal: Omit<SavedMeal, 'id'>) => void
  updateSavedMeal: (id: string, patch: Partial<SavedMeal>) => void
  deleteSavedMeal: (id: string) => void
  recipes: Recipe[]
  setRecipes: (recipes: Recipe[]) => void
  addRecipe: (recipe: Omit<Recipe, 'id'>) => void
  importMealsAndRecipes: (
    meals: SavedMeal[],
    recipes: Recipe[],
    bodyMeasurements?: BodyMeasurement[],
  ) => void
  recipesSyncStatus: RecipesSyncStatus
  recipesSyncError: string | null
  ingestRemoteRecipes: (remote: Recipe[]) => void
  syncRecipes: () => Promise<{ ok: boolean; count: number; error?: string }>
  stateSyncStatus: 'idle' | 'syncing' | 'synced' | 'error'
  /** When the cloud last confirmed a full read or save (ISO), kept between visits. */
  lastSyncOkAt: string | null
  /** Why the last sync failed, in plain words; null while all is well. */
  syncError: string | null
  lastSyncNotice: { type: 'ok' | 'error'; message: string } | null
  clearSyncNotice: () => void
  syncNow: () => Promise<{ ok: boolean; uploaded: number; error?: string }>
  addSetLog: (entry: Omit<SetLog, 'id' | 'loggedAt'> & { loggedAt?: string }) => void
  /** One set logged outside a full workout (synced on its own). */
  addQuickSet: (entry: Omit<SetLog, 'id' | 'loggedAt'>) => void
  addWeight: (input: {
    weightKg: number
    bodyFatPct?: number | null
    note?: string
    loggedAt?: string
  }) => void
  /** Edit a weigh-in's value and/or date (YYYY-MM-DD). */
  updateWeight: (id: string, patch: { weightKg?: number; loggedAt?: string }) => void
  deleteWeight: (id: string) => void
  /** Re-insert a deleted weigh-in (undo). */
  restoreWeight: (entry: WeightEntry) => void
  addBodyFat: (input: { bodyFatPct: number; loggedAt?: string }) => void
  addFood: (entry: Omit<FoodLogEntry, 'id' | 'loggedAt'>) => void
  updateFood: (
    id: string,
    patch: Partial<Omit<FoodLogEntry, 'id' | 'loggedAt'>>,
  ) => void
  deleteFood: (id: string) => void
  logSavedMeal: (mealId: string) => boolean
  profile: UserProfile
  setProfile: (profile: UserProfile) => void
  activityLogs: ActivityLog[]
  addActivityLog: (entry: Omit<ActivityLog, 'id' | 'loggedAt'> & {
    loggedAt?: string
  }) => void
  deleteActivityLog: (id: string) => void
  lifestyleLogs: LifestyleLogs
  setLifestyleEntry: (date: string, entry: LifestyleEntry) => void
  phaseHistory: PhaseHistoryEntry[]
  finishPhase: (next: NewPhaseInput) => PhaseHistoryEntry
  deletePhaseHistory: (id: string) => void
}

export type NewPhaseInput = {
  phase: Phase
  phaseName?: string
  /** Hard end date of the cycle (YYYY-MM-DD). */
  targetEndDate: string
  targetWeightKg: number | null
  targetBodyFatPct: number | null
  startWeightKg?: number | null
  macros: MacroTargets
}

const AppDataContext = createContext<AppDataContextValue | null>(null)

function updateActiveProgramDays(
  programs: WorkoutProgram[],
  activeId: string,
  updater: (days: WorkoutDay[]) => WorkoutDay[],
) {
  return programs.map((p) =>
    p.id === activeId
      ? {
          ...p,
          days: updater(p.days),
          updatedAt: new Date().toISOString(),
        }
      : p,
  )
}

const PROGRAMS_KEY = 'tn.workoutPrograms.v1'
const ACTIVE_PROGRAM_KEY = 'tn.activeProgramId.v1'
const TEMPLATES_KEY = 'tn.workoutTemplates.v1'
const EXERCISE_DEFAULTS_KEY = 'tn.exerciseDefaults.v1'

/** Fields of an exercise patch that belong to its saved defaults. */
function hasDefaultsFields(patch: Partial<Exercise>) {
  return (
    patch.defaultSets !== undefined ||
    patch.metric !== undefined ||
    patch.sets !== undefined
  )
}
const PLAN_VERSION_KEY = 'tn.officialPlanVersion'

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw == null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

/**
 * Runs before the stored workout state is read, so the first render already
 * shows the official plan instead of stale defaults.
 */
function migrateStoredPlan() {
  const version = Number(localStorage.getItem(PLAN_VERSION_KEY) ?? 0)
  const stored = {
    programs: readStored<WorkoutProgram[]>(PROGRAMS_KEY, []),
    templates: readStored<WorkoutTemplate[]>(TEMPLATES_KEY, []),
    activeProgramId: readStored<string>(ACTIVE_PROGRAM_KEY, ''),
  }
  // Saved defaults under a renamed exercise move to the new name (values kept).
  const storedDefaults = readStored<ExerciseDefaultsMap>(EXERCISE_DEFAULTS_KEY, {})
  const rekeyedDefaults = rekeyExerciseDefaults(storedDefaults)
  if (rekeyedDefaults !== storedDefaults) {
    localStorage.setItem(EXERCISE_DEFAULTS_KEY, JSON.stringify(rekeyedDefaults))
  }
  const ensured = isStalePlan(stored) ? ensureOfficialPlan(stored) : stored
  const patched = replaceSingleLegWallSitInPlan(ensured)
  const rx = applyBlock3Prescription(patched)
  const plan = withDefaultBlockActive(rx)
  const shouldWrite =
    isStalePlan(stored) ||
    patched.changed ||
    rx.changed ||
    plan.activeProgramId !== stored.activeProgramId ||
    version < OFFICIAL_PLAN_VERSION
  if (shouldWrite) {
    localStorage.setItem(PROGRAMS_KEY, JSON.stringify(plan.programs))
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(plan.templates))
    localStorage.setItem(ACTIVE_PROGRAM_KEY, JSON.stringify(plan.activeProgramId))
    localStorage.setItem(PLAN_VERSION_KEY, String(OFFICIAL_PLAN_VERSION))
    localStorage.removeItem('tn.librarySeeded.v1')
    localStorage.removeItem('tn.librarySeedVersion.v1')
  }
}

function needsPlanSeed() {
  return Number(localStorage.getItem(PLAN_SEED_KEY) ?? 0) < PLAN_SEED_VERSION
}

function markPlanSeeded() {
  localStorage.setItem(PLAN_SEED_KEY, String(PLAN_SEED_VERSION))
}

function needsCatalogSeed() {
  return (
    localStorage.getItem(CATALOG_SEED_KEY) == null &&
    localStorage.getItem('user_preset_meals') == null &&
    localStorage.getItem('tn.recipes.v3') == null
  )
}

function markCatalogSeeded() {
  localStorage.setItem(CATALOG_SEED_KEY, '1')
}

/** Writes Phase 1 / master-plan targets before the first React read. */
function migratePlanTargets() {
  const storedGoal = readStored<GoalSettings>('tn.goal.v2', DEFAULT_GOAL)
  const storedMacros = readStored<PhaseMacroPresets>(
    'tn.macroPresets.v1',
    DEFAULT_PHASE_MACROS,
  )
  if (
    !needsPlanSeed() &&
    !isStaleMasterPlanGoal(storedGoal) &&
    !isStaleBulkMacros(storedMacros)
  ) {
    return
  }
  localStorage.setItem('tn.goal.v2', JSON.stringify(DEFAULT_GOAL))
  localStorage.setItem('tn.phase', JSON.stringify(DEFAULT_PHASE))
  localStorage.setItem(
    'tn.macroPresets.v1',
    JSON.stringify(DEFAULT_PHASE_MACROS),
  )
}

function migrateWeightSeed() {
  const weights = readStored<WeightEntry[]>('tn.weightLogs', [])
  const next = applySeedWeightLogs(weights)
  if (next !== weights) {
    localStorage.setItem('tn.weightLogs', JSON.stringify(next))
  }
}

const LOCAL_ONLY_IMPORT_KEY = 'tn.localOnlyImport.v1'

/** Week start and custom habits used to be saved on one device only: move them into the synced state. */
function migrateLocalOnlyData() {
  if (localStorage.getItem(LOCAL_ONLY_IMPORT_KEY) != null) return
  const before = normalizeCoach(readStored<unknown>(COACH_STORAGE_KEY, {}))
  const next = importLocalOnlyData(before, {
    weekStart: readStored<unknown>(WEEK_START_STORAGE_KEY, 0),
    habits: readStored<unknown>('tn.habits', []),
  })
  if (next !== before) localStorage.setItem(COACH_STORAGE_KEY, JSON.stringify(next))
  localStorage.setItem(LOCAL_ONLY_IMPORT_KEY, '1')
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  useState(migrateLocalOnlyData)
  useState(migrateStoredPlan)
  useState(migratePlanTargets)
  useState(migrateWeightSeed)
  const defaults = useMemo(() => createDefaultPrograms(), [])
  const [, setPhaseState] = useLocalStorage<Phase>(
    'tn.phase',
    DEFAULT_PHASE,
  )
  const [goalRaw, setGoalRaw] = useLocalStorage<GoalSettings>(
    'tn.goal.v2',
    DEFAULT_GOAL,
  )
  const goal = useMemo(() => normalizeGoal(goalRaw), [goalRaw])
  const setGoal = useCallback(
    (next: GoalSettings) => setGoalRaw(normalizeGoal(next)),
    [setGoalRaw],
  )
  const [macroPresetsRaw, setMacroPresetsRaw] =
    useLocalStorage<PhaseMacroPresets>('tn.macroPresets.v1', DEFAULT_PHASE_MACROS)
  const macroPresets = useMemo(
    () => normalizeMacroPresets(macroPresetsRaw),
    [macroPresetsRaw],
  )
  const setMacroPresets = useCallback(
    (
      next:
        | PhaseMacroPresets
        | ((prev: PhaseMacroPresets) => PhaseMacroPresets),
    ) => {
      setMacroPresetsRaw((prev) =>
        normalizeMacroPresets(
          typeof next === 'function' ? next(normalizeMacroPresets(prev)) : next,
        ),
      )
    },
    [setMacroPresetsRaw],
  )
  const [phaseHistoryRaw, setPhaseHistory] = useLocalStorage<PhaseHistoryEntry[]>(
    'tn.phaseHistory.v1',
    [],
  )
  const [workoutProgramsRaw, setWorkoutProgramsRaw] = useLocalStorage<
    WorkoutProgram[]
  >(PROGRAMS_KEY, defaults)
  const [activeProgramId, setActiveProgramIdState] = useLocalStorage<string>(
    ACTIVE_PROGRAM_KEY,
    DEFAULT_ACTIVE_PROGRAM_ID,
  )
  const [workoutTemplates, setWorkoutTemplates] = useLocalStorage<
    WorkoutTemplate[]
  >(TEMPLATES_KEY, [])
  const [exerciseDefaults, setExerciseDefaults] = useLocalStorage<ExerciseDefaultsMap>(
    EXERCISE_DEFAULTS_KEY,
    {},
  )
  // Synchronous mirror so remote merges see a default the moment it is saved.
  const exerciseDefaultsRef = useRef<ExerciseDefaultsMap>(exerciseDefaults)

  const rememberExerciseDefaults = useCallback(
    (incoming: ExerciseDefaultsMap) => {
      const merged = mergeExerciseDefaults(exerciseDefaultsRef.current, incoming)
      if (merged === exerciseDefaultsRef.current) return false
      exerciseDefaultsRef.current = merged
      setExerciseDefaults(merged)
      return true
    },
    [setExerciseDefaults],
  )

  const setWorkoutPrograms = useCallback(
    (
      next:
        | WorkoutProgram[]
        | ((prev: WorkoutProgram[]) => WorkoutProgram[]),
    ) => {
      setWorkoutProgramsRaw((prev) => {
        const normalizedPrev = prev.map(normalizeWorkoutProgram)
        const resolved =
          typeof next === 'function' ? next(normalizedPrev) : next
        return resolved.map(normalizeWorkoutProgram)
      })
    },
    [setWorkoutProgramsRaw],
  )

  const workoutPrograms = useMemo(
    () => workoutProgramsRaw.map(normalizeWorkoutProgram),
    [workoutProgramsRaw],
  )

  /** Device cache of the sets inside the workout logs (those are the synced source). */
  const [setLogsRaw, setSetLogs] = useLocalStorage<SetLog[]>('tn.setLogs', [])
  const [consistencyDayMarks, setConsistencyDayMarks] =
    useLocalStorage<ConsistencyDayMarks>('tn.consistencyDayMarks.v1', {})
  const [consistencyWeekNotes, setConsistencyWeekNotes] =
    useLocalStorage<ConsistencyWeekNotes>('tn.consistencyWeekNotes.v1', {})
  const [morningDefault] = useState(createDefaultMorningState)
  const [morningRoutineRaw, setMorningRoutineRaw] =
    useLocalStorage<MorningRoutineState>(MORNING_STORAGE_KEY, morningDefault)
  const morningRoutine = useMemo(
    () => normalizeMorningState(morningRoutineRaw),
    [morningRoutineRaw],
  )
  const updateMorning = useCallback(
    (fn: (prev: MorningRoutineState) => MorningRoutineState) => {
      setMorningRoutineRaw((raw) => fn(normalizeMorningState(raw)))
    },
    [setMorningRoutineRaw],
  )
  const [skillTreeDefault] = useState(createDefaultSkillTree)
  const [skillTreeRaw, setSkillTreeRaw] = useLocalStorage<SkillTreeState>(
    SKILL_TREE_STORAGE_KEY,
    skillTreeDefault,
  )
  const skillTree = useMemo(() => normalizeSkillTree(skillTreeRaw), [skillTreeRaw])
  const updateSkillTree = useCallback(
    (fn: (prev: SkillTreeState) => SkillTreeState) => {
      setSkillTreeRaw((raw) => fn(normalizeSkillTree(raw)))
    },
    [setSkillTreeRaw],
  )
  const [weightLogs, setWeightLogs] = useLocalStorage<WeightEntry[]>(
    'tn.weightLogs',
    [],
  )
  const [bodyMeasurements, setBodyMeasurements] = useLocalStorage<
    BodyMeasurement[]
  >('tn.bodyMeasurements.v1', [])
  const [bodyLogRaw, setBodyLogRaw] = useLocalStorage<BodyLogState>(BODY_LOG_STORAGE_KEY, {})
  const bodyLog = useMemo(() => normalizeBodyLog(bodyLogRaw), [bodyLogRaw])
  const bodyLogHistory = useMemo(
    () => deriveBodyLogHistory(bodyLog, { weightLogs, blockStartDate: skillTree.blockStartDate }),
    [bodyLog, weightLogs, skillTree.blockStartDate],
  )
  const latestBody = useMemo(() => latestBodyStats(bodyLogHistory), [bodyLogHistory])
  // Single source of truth: profile body-measurement rows (weight / waist /
  // neck / Navy fat) are folded into the body log by date — idempotent, only
  // fills empty fields, synced like any other body-log edit.
  const updateBodyLog = useCallback(
    (fn: (prev: BodyLogState) => BodyLogState) => {
      setBodyLogRaw((raw) => fn(normalizeBodyLog(raw)))
    },
    [setBodyLogRaw],
  )
  useEffect(() => {
    if (!bodyMeasurements.length) return
    const folded = foldBodyMeasurements(bodyLog, bodyLogHistory, bodyMeasurements)
    if (folded) setBodyLogRaw(folded)
  }, [bodyLog, bodyLogHistory, bodyMeasurements, setBodyLogRaw])
  const [coachDefault] = useState(createDefaultCoach)
  const [coachRaw, setCoachRaw] = useLocalStorage<CoachState>(COACH_STORAGE_KEY, coachDefault)
  const coach = useMemo(() => {
    const state = normalizeCoach(coachRaw)
    // Approved name merges must be known before any child matches exercises by name.
    setApprovedMerges(Object.values(state.merges).filter((m) => m.status === 'merged'))
    return state
  }, [coachRaw])
  // Read from the cycle, never from the saved copy: nutrition and the big plan cannot disagree.
  const phase = cyclePhase(coach.cycle)
  const updateCoach = useCallback(
    (fn: (prev: CoachState) => CoachState) => {
      setCoachRaw((raw) => fn(normalizeCoach(raw)))
    },
    [setCoachRaw],
  )
  // Finished cycles also ride in the synced state, so they reach every device
  // even when the separate phases_history table is missing.
  const phaseHistory = useMemo(() => {
    const byId = new Map(phaseHistoryRaw.map((e) => [e.id, e]))
    for (const [id, { entry }] of Object.entries(coach.phases)) {
      if (entry) byId.set(id, entry)
      else byId.delete(id)
    }
    return sortHistory([...byId.values()])
  }, [phaseHistoryRaw, coach.phases])
  useEffect(() => {
    const missing = phaseHistoryRaw.filter((e) => !coach.phases[e.id])
    if (!missing.length) return
    const updatedAt = new Date().toISOString()
    updateCoach((prev) => ({
      ...prev,
      phases: { ...Object.fromEntries(missing.map((entry) => [entry.id, { entry, updatedAt }])), ...prev.phases },
    }))
  }, [phaseHistoryRaw, coach.phases, updateCoach])
  const weekStartsOn = parseWeekStartDay(coach.weekStart.day)
  const setWeekStartsOn = useCallback(
    (day: WeekStartDay) =>
      updateCoach((prev) => ({ ...prev, weekStart: { day, updatedAt: new Date().toISOString() } })),
    [updateCoach],
  )
  const [customExercisesRaw, setCustomExercisesRaw] = useLocalStorage<CustomExerciseState>(
    EXERCISE_LIBRARY_STORAGE_KEY,
    {},
  )
  const customExercises = useMemo(
    () => normalizeCustomExercises(customExercisesRaw),
    [customExercisesRaw],
  )
  const saveCustomExercise = useCallback(
    (input: CustomExerciseInput, id?: string) => {
      let savedId = id ?? ''
      setCustomExercisesRaw((raw) => {
        const res = withCustomExercise(normalizeCustomExercises(raw), input, id)
        savedId = res.id
        return res.state
      })
      return savedId
    },
    [setCustomExercisesRaw],
  )
  const deleteCustomExercise = useCallback(
    (id: string) => {
      setCustomExercisesRaw((raw) => withoutCustomExercise(normalizeCustomExercises(raw), id))
    },
    [setCustomExercisesRaw],
  )
  const setLogs = useMemo(
    () =>
      [...setLogsRaw, ...Object.values(coach.quickSets).map((q) => q.set)].map((log) => {
        const exerciseName = resolveExerciseAlias(log.exerciseName)
        return exerciseName === log.exerciseName ? log : { ...log, exerciseName }
      }),
    // Re-read when the user approves or undoes a name merge.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setLogsRaw, coach.merges, coach.quickSets],
  )
  const [foodLogs, setFoodLogs] = useLocalStorage<FoodLogEntry[]>(
    'tn.foodLogs',
    [],
  )
  const [routines, setRoutines] = useLocalStorage<Routine[]>('tn.routines.v1', [])
  const [focusTracks, setFocusTracks] = useLocalStorage<FocusTrack[]>(
    'tn.focusTracks.v1',
    [],
  )
  const [foodCategories, setFoodCategories] = useLocalStorage<FoodCategory[]>(
    'tn.foodCategories.v1',
    DEFAULT_FOOD_CATEGORIES,
  )
  const [savedMeals, setSavedMeals] = useLocalStorage<SavedMeal[]>(
    'user_preset_meals',
    loadPresetMeals(),
  )
  const [recipes, setRecipes] = useLocalStorage<Recipe[]>(
    'tn.recipes.live.v1',
    [],
  )
  const [profileRaw, setProfileRaw] = useLocalStorage<UserProfile>(
    'tn.profile.v1',
    DEFAULT_PROFILE,
  )
  const profile = useMemo(() => normalizeProfile(profileRaw), [profileRaw])
  const setProfile = useCallback(
    (next: UserProfile) => setProfileRaw(normalizeProfile(next)),
    [setProfileRaw],
  )
  const [activityLogs, setActivityLogs] = useLocalStorage<ActivityLog[]>(
    'tn.activityLogs.v1',
    [],
  )
  const [lifestyleLogs, setLifestyleLogs] = useLocalStorage<LifestyleLogs>(
    'tn.lifestyleLogs.v1',
    {},
  )
  const [recipesSyncStatus, setRecipesSyncStatus] =
    useState<RecipesSyncStatus>('idle')
  const [recipesSyncError, setRecipesSyncError] = useState<string | null>(null)
  const [stateSyncStatus, setStateSyncStatus] = useState<
    'idle' | 'syncing' | 'synced' | 'error'
  >('idle')
  const [lastSyncNotice, setLastSyncNotice] = useState<{
    type: 'ok' | 'error'
    message: string
  } | null>(null)
  const [lastSyncOkAt, setLastSyncOkAt] = useLocalStorage<string | null>('tn.lastSyncOkAt.v1', null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const markSynced = useCallback(() => {
    setStateSyncStatus('synced')
    setSyncError(null)
    setLastSyncOkAt(new Date().toISOString())
  }, [setLastSyncOkAt])
  const markSyncFailed = useCallback((message: string) => {
    setStateSyncStatus('error')
    setSyncError(explainSyncError(message))
  }, [])
  const hydratedRef = useRef(false)
  const skipNextPush = useRef(false)
  const localDirtyRef = useRef(false)
  // Bumped on every local edit; a cloud push only clears "dirty" when no edit
  // landed while it was in flight (else a pull could revert that edit).
  const dirtyGenRef = useRef(0)
  const markDirty = useCallback(() => {
    localDirtyRef.current = true
    dirtyGenRef.current += 1
    setUnsyncedEdits(true)
  }, [])
  // Edits from an earlier visit, or whose upload failed: the cloud may have moved
  // on meanwhile, so it is read before this device writes again.
  const staleEditsRef = useRef(hasUnsyncedEdits())
  /** Uploads finished in this visit: a read that started before one of them is out of date. */
  const uploadsRef = useRef(0)
  /** Only the newest of several overlapping cloud reads may be applied. */
  const readsRef = useRef(0)
  const hydrateRef = useRef<((reason: 'load' | 'refetch') => Promise<void>) | null>(null)
  // Restored data was merged with the cloud state; the next good save ends the import.
  const importMergedRef = useRef(false)
  const flushTimerRef = useRef<number>(0)
  /** For edits defined above `flushCloud` that upload at once. */
  const flushCloudRef = useRef<
    ((reason: string, patch?: Partial<Omit<SyncedAppState, 'updatedAt'>>) => Promise<boolean>) | null
  >(null)
  const snapshotRef = useRef<Omit<SyncedAppState, 'updatedAt'> | null>(null)

  const activeProgram =
    workoutPrograms.find((p) => p.id === activeProgramId) ??
    workoutPrograms.find((p) => p.id === DEFAULT_ACTIVE_PROGRAM_ID) ??
    workoutPrograms[0] ??
    null

  const workoutDays = activeProgram?.days ?? []
  const macroTargets = macroPresets[phase]

  const setMacroTargets = useCallback(
    (targets: MacroTargets) => {
      setMacroPresets((prev) => ({ ...prev, [phase]: targets }))
    },
    [phase, setMacroPresets],
  )

  const setWorkoutDays = useCallback(
    (days: WorkoutDay[]) => {
      if (!activeProgram) return
      setWorkoutPrograms((prev) =>
        updateActiveProgramDays(prev, activeProgram.id, () => days),
      )
    },
    [activeProgram, setWorkoutPrograms],
  )

  // One-time macro migration: the previous bulk default (2650 / 160P / 330C /
  // 70F) becomes the new default (2800 / 160 / 380 / 70). Exact-match only, so a
  // custom target is never touched; idempotent on every device / remote pull.
  useEffect(() => {
    if (!isPreviousBulkDefault(macroPresets.bulk)) return
    setMacroPresets((prev) =>
      isPreviousBulkDefault(prev.bulk) ? { ...prev, bulk: { ...DEFAULT_MACRO_BULK } } : prev,
    )
  }, [macroPresets.bulk, setMacroPresets])

  // AI check-in cycle: a stale 56-day interval (not chosen by the user in the
  // last week) is reset to the 28-day default, so the dashboard badge and the
  // AI export agree. Stamped, so the cycle's last-write-wins sync carries it.
  useEffect(() => {
    if (profile.aiCheckinIntervalDays !== 56) return
    if ((profile.aiCheckinUpdatedAt ?? '') >= AI_INTERVAL_OVERRIDE_FLOOR) return
    setProfileRaw((raw) => {
      const current = normalizeProfile(raw)
      if (current.aiCheckinIntervalDays !== 56) return raw
      return normalizeProfile({
        ...current,
        aiCheckinIntervalDays: AI_CHECKIN_INTERVAL_DAYS,
        aiCheckinUpdatedAt: new Date().toISOString(),
      })
    })
  }, [profile.aiCheckinIntervalDays, profile.aiCheckinUpdatedAt, setProfileRaw])

  // Skill slots (strict 1 in, 1 out): the active stage of every focused track
  // sits in its designated Block 3 slot with its exact target; a slot without
  // a focused owner holds its Block 3 default again. Runs for any change of the
  // tree or plan (stage advance, undo, focus toggle, migration, other device);
  // idempotent. Stored defaults are overlaid on the result (newest wins), so a
  // restored slot default shows the user's own saved values at once.
  useEffect(() => {
    if (!activeProgram) return
    const at = new Date().toISOString()
    // A copy of Block 1 or 2 has no skill slots: its own exercises stay.
    const days = stableSlotDays(activeProgram.days, skillTree, at)
    if (activeProgram.rxRev != null && days.changes.length) {
      const programId = activeProgram.id
      // Placements never write saved-defaults rows: a stage target is stamped
      // on the plan copy (newer than any older save, so it shows), and anything
      // the user saves after that wins. Writing rows here used to overwrite the
      // user's own saved weights on every focus toggle.
      setWorkoutPrograms((prev) =>
        applyStoredDefaultsToPrograms(
          updateActiveProgramDays(prev, programId, (current) => stableSlotDays(current, skillTree, at).days),
          exerciseDefaultsRef.current,
        ).programs,
      )
    }
    if (reconcileSlotTemplates(workoutTemplates, skillTree, at).changed) {
      setWorkoutTemplates((prev) => reconcileSlotTemplates(prev, skillTree, at).templates)
    }
    // Stages already sitting in the plan (e.g. OAC weighted chin-ups) must not
    // show "טרם שובץ" — stamp slotsAppliedAt once when the exercise is present.
    const stamped = stampScheduledStages(skillTree, activeProgram.days)
    if (stamped !== skillTree) updateSkillTree(() => stamped)
  }, [
    activeProgram,
    skillTree,
    workoutTemplates,
    rememberExerciseDefaults,
    setWorkoutPrograms,
    setWorkoutTemplates,
    updateSkillTree,
  ])

  // Block 3 prescription revs: saved defaults rows (global + this block's own)
  // written before an exercise's official stamp would overlay older numbers
  // back onto the plan. Re-stamp them once with the official values, AT the
  // stamp itself: every row saved after it (any "save as default") and every
  // workout finished after it stays newer and wins. Rows are never judged by
  // their values, so a user's own pyramid (e.g. 22.5 / 15 / 15) always sticks.
  useEffect(() => {
    const program = workoutPrograms.find((p) => p.id === DEFAULT_ACTIVE_PROGRAM_ID)
    if (!program || (program.rxRev ?? 0) < BLOCK3_RX_REV) return
    const rows = block3PrescribedExercises().flatMap((ex) => {
      const stamp = ex.defaultsUpdatedAt
      if (!stamp) return []
      const own = [exerciseDefaults[exerciseDefaultsKey(ex.name)], exerciseDefaults[blockExerciseKey(program.id, ex.name)]]
      const stale = own.some((row) => row && !row.notesOnly && row.updatedAt < stamp)
      if (!stale) return []
      const values = { ...defaultsFromExercise(ex), metric: resolveExerciseMetric(ex) }
      return [storedDefaultsFromValues(ex.name, values, stamp), storedDefaultsFromValues(ex.name, values, stamp, program.id)]
    })
    if (!rows.length) return
    const map: ExerciseDefaultsMap = Object.fromEntries(rows.map((row) => [row.exerciseKey, row]))
    if (!rememberExerciseDefaults(map)) return
    setWorkoutPrograms((prev) => applyStoredDefaultsToPrograms(prev, map).programs)
    setWorkoutTemplates((prev) => applyStoredDefaultsToTemplates(prev, map).templates)
    void pushExerciseDefaults(rows).then((res) => {
      if (!res.ok) console.warn('[AppData] Block 3 defaults kept locally only', res.error)
    })
  }, [workoutPrograms, exerciseDefaults, rememberExerciseDefaults, setWorkoutPrograms, setWorkoutTemplates])

  const updateWorkoutDay = useCallback(
    (dayId: string, patch: Partial<WorkoutDay>) => {
      if (!activeProgram) return
      setWorkoutPrograms((prev) =>
        updateActiveProgramDays(prev, activeProgram.id, (days) =>
          days.map((d) => (d.id === dayId ? { ...d, ...patch } : d)),
        ),
      )
    },
    [activeProgram, setWorkoutPrograms],
  )

  const addExercise = useCallback(
    (
      dayId: string,
      exercise: Omit<Exercise, 'id'>,
      sessionId?: string | null,
    ) => {
      if (!activeProgram) return
      const nextEx = { ...exercise, id: uid() }
      setWorkoutPrograms((prev) =>
        updateActiveProgramDays(prev, activeProgram.id, (days) =>
          days.map((d) => {
            if (d.id !== dayId) return d
            const day = normalizeWorkoutDay(d)
            if (sessionId) {
              return {
                ...day,
                sessions: day.sessions.map((s) =>
                  s.id === sessionId
                    ? { ...s, exercises: [...s.exercises, nextEx] }
                    : s,
                ),
              }
            }
            return {
              ...day,
              exercises: [...day.exercises, nextEx],
            }
          }),
        ),
      )
    },
    [activeProgram, setWorkoutPrograms],
  )

  const updateExercise = useCallback(
    (dayId: string, exerciseId: string, rawPatch: Partial<Exercise>) => {
      if (!activeProgram) return
      // Mark dirty before React effects so a concurrent remote hydrate cannot
      // overwrite the in-flight defaults edit with a stale cloud snapshot.
      markDirty()

      // Defaults edited in the program editor become the exercise's saved
      // defaults too, so every weekday + the next Start Workout agree.
      let patch = rawPatch
      let single: ExerciseDefaultsMap | null = null
      const current = activeProgram.days
        .map(normalizeWorkoutDay)
        .find((d) => d.id === dayId)
      const existing = current
        ? dayAllExercises(current).find((e) => e.id === exerciseId)
        : undefined
      if (existing?.fixedPrescription) {
        // Keeps its own numbers: only this copy changes.
        patch = { ...rawPatch, defaultsUpdatedAt: new Date().toISOString() }
      } else if (existing && hasDefaultsFields(rawPatch)) {
        const merged = { ...existing, ...rawPatch }
        const updatedAt = rawPatch.defaultsUpdatedAt ?? new Date().toISOString()
        const values = { ...defaultsFromExercise(merged), metric: resolveExerciseMetric(merged) }
        const row = storedDefaultsFromValues(merged.name, values, updatedAt)
        // This block's own default too, so it outranks saves made in other blocks.
        const blockRow = storedDefaultsFromValues(merged.name, values, updatedAt, activeProgram.id)
        single = { [row.exerciseKey]: row, [blockRow.exerciseKey]: blockRow }
        patch = { ...rawPatch, metric: row.metric, defaultsUpdatedAt: updatedAt }
        rememberExerciseDefaults(single)
        void pushExerciseDefaults([row, blockRow]).then((res) => {
          if (!res.ok) setLastSyncNotice({ type: 'error', message: res.error })
        })
      }
      // A note edited here becomes the exercise's saved note; the notes effect
      // mirrors it onto every other copy (weekdays, programs, templates).
      if (
        existing &&
        'notes' in rawPatch &&
        (rawPatch.notes ?? '').trim() !== (existing.notes ?? '').trim()
      ) {
        const name = rawPatch.name ?? existing.name
        const noteRow = storedNotesRow(
          name,
          rawPatch.notes ?? '',
          exerciseDefaultsRef.current[exerciseDefaultsKey(name)],
        )
        patch = {
          ...patch,
          notes: noteRow.notes || undefined,
          notesUpdatedAt: noteRow.notesUpdatedAt,
        }
        rememberExerciseDefaults({ [noteRow.exerciseKey]: noteRow })
        void pushExerciseNotes(noteRow).then((res) => {
          if (!res.ok) console.warn('[AppData] exercise note kept in app_state only', res.error)
        })
      }

      setWorkoutPrograms((prev) => {
        const next = updateActiveProgramDays(prev, activeProgram.id, (days) =>
          days.map((d) => {
            if (d.id !== dayId) return d
            const day = normalizeWorkoutDay(d)
            return {
              ...day,
              sessions: day.sessions.map((s) => ({
                ...s,
                exercises: s.exercises.map((e) =>
                  e.id === exerciseId ? { ...e, ...patch } : e,
                ),
              })),
              exercises: day.exercises.map((e) =>
                e.id === exerciseId ? { ...e, ...patch } : e,
              ),
            }
          }),
        )
        return single ? applyStoredDefaultsToPrograms(next, single).programs : next
      })
      if (single) {
        const map = single
        setWorkoutTemplates((prev) => applyStoredDefaultsToTemplates(prev, map).templates)
      }
    },
    [activeProgram, markDirty, rememberExerciseDefaults, setWorkoutPrograms, setWorkoutTemplates],
  )

  const deleteExercise = useCallback(
    (dayId: string, exerciseId: string) => {
      if (!activeProgram) return
      setWorkoutPrograms((prev) =>
        updateActiveProgramDays(prev, activeProgram.id, (days) =>
          days.map((d) => {
            if (d.id !== dayId) return d
            const day = normalizeWorkoutDay(d)
            return {
              ...day,
              sessions: day.sessions.map((s) => ({
                ...s,
                exercises: s.exercises.filter((e) => e.id !== exerciseId),
              })),
              exercises: day.exercises.filter((e) => e.id !== exerciseId),
            }
          }),
        ),
      )
    },
    [activeProgram, setWorkoutPrograms],
  )

  const removeDaySession = useCallback(
    (dayId: string, sessionId: string) => {
      if (!activeProgram) return
      setWorkoutPrograms((prev) =>
        updateActiveProgramDays(prev, activeProgram.id, (days) =>
          days.map((d) => {
            if (d.id !== dayId) return d
            const day = normalizeWorkoutDay(d)
            return {
              ...day,
              sessions: day.sessions.filter((s) => s.id !== sessionId),
            }
          }),
        ),
      )
    },
    [activeProgram, setWorkoutPrograms],
  )

  /**
   * Defaults edited in the template editor (exercise stamped newer than its
   * previous copy and than its saved row) become the exercise's saved defaults
   * — global + the active block — and every plan copy shows them. Untouched,
   * seed or swapped-in rows carry an older / equal stamp and are skipped.
   */
  const persistTemplateDefaults = useCallback(
    (exercises: Exercise[], previous: Exercise[]) => {
      const before = new Map(previous.map((e) => [e.id, e.defaultsUpdatedAt ?? '']))
      const blockId = activeProgram?.id
      const rows = exercises.flatMap((ex) => {
        const at = ex.defaultsUpdatedAt
        if (!at || !ex.name.trim() || at <= (before.get(ex.id) ?? '')) return []
        const saved = exerciseDefaultsRef.current[exerciseDefaultsKey(ex.name)]
        if (saved && !saved.notesOnly && saved.updatedAt >= at) return []
        const values = { ...defaultsFromExercise(ex), metric: resolveExerciseMetric(ex) }
        return [
          storedDefaultsFromValues(ex.name, values, at),
          ...(blockId ? [storedDefaultsFromValues(ex.name, values, at, blockId)] : []),
        ]
      })
      if (!rows.length) return
      const unique = [...new Map(rows.map((r) => [r.exerciseKey, r] as const)).values()]
      markDirty()
      rememberExerciseDefaults(Object.fromEntries(unique.map((r) => [r.exerciseKey, r])))
      setWorkoutPrograms((prev) => applyStoredDefaultsToPrograms(prev, exerciseDefaultsRef.current).programs)
      void pushExerciseDefaults(unique).then((res) => {
        if (!res.ok) setLastSyncNotice({ type: 'error', message: res.error })
      })
    },
    [activeProgram?.id, markDirty, rememberExerciseDefaults, setWorkoutPrograms],
  )

  const addWorkoutTemplate = useCallback(
    (template: Omit<WorkoutTemplate, 'id' | 'updatedAt'>) => {
      persistTemplateDefaults(template.exercises, [])
      const id = uid()
      setWorkoutTemplates((prev) => [
        ...prev,
        {
          ...template,
          id,
          updatedAt: new Date().toISOString(),
        },
      ])
      return id
    },
    [persistTemplateDefaults, setWorkoutTemplates],
  )

  const updateWorkoutTemplate = useCallback(
    (
      id: string,
      patch: Partial<Pick<WorkoutTemplate, 'name' | 'exercises' | 'estimatedCalories'>>,
    ) => {
      if (patch.exercises) {
        persistTemplateDefaults(
          patch.exercises,
          workoutTemplates.find((t) => t.id === id)?.exercises ?? [],
        )
      }
      setWorkoutTemplates((prev) =>
        prev.map((t) =>
          t.id === id
            ? { ...t, ...patch, updatedAt: new Date().toISOString() }
            : t,
        ),
      )
    },
    [persistTemplateDefaults, setWorkoutTemplates, workoutTemplates],
  )

  const saveWorkoutExerciseOrder = useCallback(
    (input: {
      workoutName: string
      sourceTemplateId?: string | null
      orderedNames: string[]
    }) => {
      const names = input.orderedNames.map(canonicalExerciseKey).filter(Boolean)
      if (!names.length) return
      // Never let a pull land between this edit and its cloud flush.
      markDirty()
      const now = new Date().toISOString()
      const sameWorkout = (name: string, sourceTemplateId?: string | null) => {
        if (input.sourceTemplateId && sourceTemplateId === input.sourceTemplateId) return true
        return name.trim() === input.workoutName.trim()
      }
      const reorderList = <T extends { name: string }>(list: T[]): T[] => {
        const byName = new Map(list.map((ex) => [canonicalExerciseKey(ex.name), ex]))
        const next: T[] = []
        const seen = new Set<string>()
        for (const name of names) {
          const ex = byName.get(name)
          if (!ex || seen.has(name)) continue
          next.push(ex)
          seen.add(name)
        }
        for (const ex of list) {
          if (!next.includes(ex)) next.push(ex)
        }
        return next.every((ex, i) => ex === list[i]) ? list : next
      }

      setWorkoutTemplates((prev) =>
        prev.map((t) => {
          if (!sameWorkout(t.name, t.id)) return t
          const exercises = reorderList(t.exercises)
          return exercises === t.exercises ? t : { ...t, exercises, updatedAt: now }
        }),
      )
      const programId = activeProgram?.id
      setWorkoutPrograms((prev) =>
        prev.map((program) => {
          if (program.id !== programId) return program
          let touched = false
          const days = program.days.map((day) => {
            let dayTouched = false
            const sessions = (day.sessions ?? []).map((session) => {
              if (!sameWorkout(session.name, session.sourceTemplateId)) return session
              const exercises = reorderList(session.exercises)
              if (exercises === session.exercises) return session
              dayTouched = true
              return { ...session, exercises }
            })
            const standalone =
              day.exercises?.length && sameWorkout(day.focus || day.title)
                ? reorderList(day.exercises)
                : day.exercises
            if (standalone !== day.exercises) dayTouched = true
            if (!dayTouched) return day
            touched = true
            return { ...day, sessions, exercises: standalone ?? day.exercises }
          })
          return touched ? { ...program, days, updatedAt: now } : program
        }),
      )
    },
    [activeProgram?.id, markDirty, setWorkoutPrograms, setWorkoutTemplates],
  )

  const swapPlanExercise = useCallback(
    (input: {
      workoutName: string
      sourceTemplateId?: string | null
      oldName: string
      next: Omit<Exercise, 'id'>
      snapshot?: ExerciseDefaultValues
      keepId?: boolean
    }): { replaced: number; duplicate: boolean } => {
      const oldKey = canonicalExerciseKey(input.oldName)
      const nextKey = canonicalExerciseKey(input.next.name)
      if (!oldKey || !nextKey || oldKey === nextKey) return { replaced: 0, duplicate: false }
      const sameWorkout = (name: string, sourceTemplateId?: string | null) => {
        if (input.sourceTemplateId && sourceTemplateId === input.sourceTemplateId) return true
        return name.trim() === input.workoutName.trim()
      }
      let replaced = 0
      let duplicate = false
      /** Same index, fresh id; skill-stage rows (owned by the Skill Tree) are never touched. */
      const swapList = (list: Exercise[]): Exercise[] => {
        const res = swapExerciseInList(list, input.oldName, input.next, { keepId: input.keepId })
        if (res.status === 'duplicate') duplicate = true
        if (res.status === 'replaced') replaced += 1
        return res.list
      }
      // Computed synchronously from the current state so the caller gets the result.
      const now = new Date().toISOString()
      const nextTemplates = workoutTemplates.map((t) => {
        if (!sameWorkout(t.name, t.id)) return t
        const exercises = swapList(t.exercises)
        return exercises === t.exercises ? t : { ...t, exercises, updatedAt: now }
      })
      const programId = activeProgram?.id
      const nextPrograms = workoutPrograms.map((program) => {
        if (program.id !== programId) return program
        let touched = false
        const days = program.days.map((day) => {
          let dayTouched = false
          const sessions = (day.sessions ?? []).map((session) => {
            if (!sameWorkout(session.name, session.sourceTemplateId)) return session
            const exercises = swapList(session.exercises)
            if (exercises === session.exercises) return session
            dayTouched = true
            return { ...session, exercises }
          })
          const standalone =
            day.exercises?.length && sameWorkout(day.focus || day.title) ? swapList(day.exercises) : day.exercises
          if (standalone !== day.exercises) dayTouched = true
          if (!dayTouched) return day
          touched = true
          return { ...day, sessions, exercises: standalone ?? day.exercises }
        })
        return touched ? { ...program, days, updatedAt: now } : program
      })
      if (!replaced) return { replaced: 0, duplicate }
      // Never let a pull land between this edit and its cloud flush.
      markDirty()
      let programsOut = nextPrograms
      let templatesOut = nextTemplates
      if (input.snapshot) {
        const rows = [
          storedDefaultsFromValues(input.oldName, input.snapshot, now),
          ...(programId ? [storedDefaultsFromValues(input.oldName, input.snapshot, now, programId)] : []),
        ]
        rememberExerciseDefaults(Object.fromEntries(rows.map((r) => [r.exerciseKey, r])))
        // Other copies of the outgoing exercise (other workouts) show it too.
        programsOut = applyStoredDefaultsToPrograms(nextPrograms, exerciseDefaultsRef.current).programs
        templatesOut = applyStoredDefaultsToTemplates(nextTemplates, exerciseDefaultsRef.current).templates
        void pushExerciseDefaults(rows).then((res) => {
          if (!res.ok) console.warn('[AppData] swap snapshot kept locally only', res.error)
        })
      }
      setWorkoutTemplates(templatesOut)
      setWorkoutPrograms(programsOut)
      // Uploaded now, not with the next batch: the app is often closed right after a workout.
      window.clearTimeout(flushTimerRef.current)
      void flushCloudRef.current?.('swap-exercise', {
        workoutPrograms: programsOut.map(normalizeWorkoutProgram),
        workoutTemplates: templatesOut,
      })
      return { replaced, duplicate }
    },
    [
      activeProgram?.id,
      markDirty,
      rememberExerciseDefaults,
      setWorkoutPrograms,
      setWorkoutTemplates,
      workoutPrograms,
      workoutTemplates,
    ],
  )

  const deleteWorkoutTemplate = useCallback(
    (id: string) => {
      setWorkoutTemplates((prev) => prev.filter((t) => t.id !== id))
    },
    [setWorkoutTemplates],
  )

  const assignTemplateToDay = useCallback(
    (dayId: string, templateId: string, exercisesOverride?: Exercise[]) => {
      if (!activeProgram) return
      const template = workoutTemplates.find((t) => t.id === templateId)
      const source = exercisesOverride ?? template?.exercises
      if (!source) return
      const sessionName = template?.name ?? 'אימון'
      setWorkoutPrograms((prev) =>
        updateActiveProgramDays(prev, activeProgram.id, (days) =>
          days.map((d) => {
            if (d.id !== dayId) return d
            return {
              ...normalizeWorkoutDay(d),
              isRest: false,
              focus: sessionName,
              exercises: [],
              sessions: [
                {
                  id: uid(),
                  name: sessionName,
                  sourceTemplateId: templateId,
                  estimatedCalories: template?.estimatedCalories ?? null,
                  exercises: source.map((ex) => ({ ...ex, id: uid() })),
                },
              ],
            }
          }),
        ),
      )
    },
    [activeProgram, workoutTemplates, setWorkoutPrograms],
  )

  const attachTemplateToDay = useCallback(
    (dayId: string, templateId: string, exercisesOverride?: Exercise[]) => {
      if (!activeProgram) return
      const template = workoutTemplates.find((t) => t.id === templateId)
      const source = exercisesOverride ?? template?.exercises
      if (!source) return
      const sessionName = template?.name ?? 'אימון'
      setWorkoutPrograms((prev) =>
        updateActiveProgramDays(prev, activeProgram.id, (days) =>
          days.map((d) => {
            if (d.id !== dayId) return d
            const day = normalizeWorkoutDay(d)
            return {
              ...day,
              isRest: false,
              sessions: [
                ...day.sessions,
                {
                  id: uid(),
                  name: sessionName,
                  sourceTemplateId: templateId,
                  estimatedCalories: template?.estimatedCalories ?? null,
                  exercises: source.map((ex) => ({ ...ex, id: uid() })),
                },
              ],
            }
          }),
        ),
      )
    },
    [activeProgram, workoutTemplates, setWorkoutPrograms],
  )

  const setDayPlan = useCallback(
    (dayId: string, plan: DayPlan) => {
      if (!activeProgram) return
      const template =
        plan.type === 'template'
          ? workoutTemplates.find((t) => t.id === plan.templateId)
          : undefined
      if (plan.type === 'template' && !template) return
      setWorkoutPrograms((prev) =>
        updateActiveProgramDays(prev, activeProgram.id, (days) =>
          days.map((d) => {
            if (d.id !== dayId) return d
            if (plan.type === 'rest') {
              return { ...d, isRest: true, focus: 'מנוחה', sessions: [], exercises: [] }
            }
            if (!template) {
              return { ...d, isRest: false, focus: '', sessions: [], exercises: [] }
            }
            return {
              ...d,
              isRest: false,
              focus: template.name,
              sessions: [
                {
                  id: uid(),
                  name: template.name,
                  sourceTemplateId: template.id,
                  estimatedCalories: template.estimatedCalories ?? null,
                  exercises: template.exercises.map((ex) => ({ ...ex, id: uid() })),
                },
              ],
            }
          }),
        ),
      )
    },
    [activeProgram, workoutTemplates, setWorkoutPrograms],
  )

  const resetDayToOfficialPlan = useCallback(
    (dayId: string) => {
      if (!activeProgram) return
      const current = activeProgram.days.find((d) => d.id === dayId)
      if (!current) return
      const block = officialBlockForProgram(activeProgram.id)
      if (!block) return
      const official = officialDayFor(current.dayNumber, block)
      setWorkoutPrograms((prev) =>
        updateActiveProgramDays(prev, activeProgram.id, (days) =>
          days.map((d) => {
            if (d.id !== dayId) return d
            return {
              ...official,
              id: d.id,
              dayNumber: d.dayNumber,
              title: d.title,
            }
          }),
        ),
      )
    },
    [activeProgram, setWorkoutPrograms],
  )

  const saveDayAsTemplate = useCallback(
    (dayId: string, name: string) => {
      const day = activeProgram?.days.find((d) => d.id === dayId)
      if (!day) return
      const normalized = normalizeWorkoutDay(day)
      addWorkoutTemplate({
        name: name.trim() || day.title,
        exercises: dayAllExercises(normalized).map((ex) => ({
          ...ex,
          id: uid(),
        })),
      })
    },
    [activeProgram, addWorkoutTemplate],
  )

  const openBlock = useCallback<AppDataContextValue['openBlock']>(
    ({ sourceId, number, title, startDate, logs }) => {
      if (!activeProgram) return
      const now = new Date().toISOString()
      const planned = blockTimeline(skillTree).endDate
      const dayBefore = shiftDateKey(startDate, -1)
      const closed: WorkoutProgram = {
        ...activeProgram,
        name: skillTree.blockLabel,
        archivedAt: now,
        updatedAt: now,
        block: {
          number: programBlockNumber(activeProgram) ?? number - 1,
          title: skillTree.blockTitle,
          startDate: skillTree.blockStartDate,
          endDate: dayBefore < planned ? dayBefore : planned,
        },
      }
      const id = uid()
      const latest = logs ? { stored: exerciseDefaultsRef.current, logs } : undefined
      markDirty()
      setWorkoutPrograms((prev) => {
        const source = prev.find((p) => p.id === sourceId)
        if (!source) return prev
        return [...prev.map((p) => (p.id === closed.id ? closed : p)), copyAsNewBlock(source, { id, number, title }, latest)]
      })
      setActiveProgramIdState(id)
    },
    [activeProgram, markDirty, setActiveProgramIdState, setWorkoutPrograms, skillTree],
  )

  const updateProgram = useCallback<AppDataContextValue['updateProgram']>(
    (id, update) => {
      setWorkoutPrograms((prev) =>
        prev.map((p) => (p.id === id ? { ...update(p), updatedAt: new Date().toISOString() } : p)),
      )
    },
    [setWorkoutPrograms],
  )

  const deleteProgram = useCallback(
    (id: string) => {
      if (id === activeProgram?.id) return
      setWorkoutPrograms((prev) => prev.filter((p) => p.id !== id))
    },
    [activeProgram?.id, setWorkoutPrograms],
  )

  const toggleConsistencyDay = useCallback(
    (date: string) => {
      setConsistencyDayMarks((prev) => {
        const logHas = setLogs.some((s) => s.loggedAt.startsWith(date))
        const current = Object.prototype.hasOwnProperty.call(prev, date)
          ? prev[date]
          : logHas
        const done =
          typeof current === 'boolean' ? current : current?.done === true
        return { ...prev, [date]: { done: !done } }
      })
    },
    [setConsistencyDayMarks, setLogs],
  )

  const setConsistencyDayMark = useCallback(
    (date: string, mark: ConsistencyDayAssignment) => {
      setConsistencyDayMarks((prev) => ({ ...prev, [date]: mark }))
    },
    [setConsistencyDayMarks],
  )

  const setWeekConsistencyCount = useCallback(
    (weekStart: Date, count: number) => {
      setConsistencyDayMarks((prev) => marksForWeekCount(weekStart, count, prev))
    },
    [setConsistencyDayMarks],
  )

  const setWeekNote = useCallback(
    (noteKey: string, text: string) => {
      const trimmed = text.trim().slice(0, WEEK_NOTE_MAX_LENGTH)
      setConsistencyWeekNotes((prev) => {
        if ((prev[noteKey]?.text ?? '') === trimmed) return prev
        return {
          ...prev,
          [noteKey]: { text: trimmed, updatedAt: new Date().toISOString() },
        }
      })
    },
    [setConsistencyWeekNotes],
  )

  const setMorningCompletion = useCallback(
    (date: string, routine: MorningRoutineId | null) => {
      const updatedAt = new Date().toISOString()
      updateMorning((prev) => ({
        ...prev,
        completions: {
          ...prev.completions,
          [date]: routine
            ? { done: true, routine, updatedAt }
            : { done: false, updatedAt },
        },
      }))
    },
    [updateMorning],
  )

  const setEveningForearmsDone = useCallback(
    (date: string, done: boolean) => {
      const updatedAt = new Date().toISOString()
      updateMorning((prev) => ({ ...prev, evening: { ...prev.evening, [date]: { done, updatedAt } } }))
    },
    [updateMorning],
  )

  const updateEveningItem = useCallback(
    (
      id: EveningItemId,
      patch: Partial<Pick<EveningItem, 'name' | 'prescription' | 'cue' | 'dayType'>>,
    ) => {
      const updatedAt = new Date().toISOString()
      updateMorning((prev) => ({
        ...prev,
        eveningItems: { ...prev.eveningItems, [id]: { ...prev.eveningItems[id], ...patch, updatedAt } },
      }))
    },
    [updateMorning],
  )

  const setMorningWeekCount = useCallback(
    (weekStart: Date, count: number, fallbackRoutine: MorningRoutineId) => {
      updateMorning((prev) => ({
        ...prev,
        completions: completionsForWeekCount(
          weekStart,
          count,
          prev.completions,
          fallbackRoutine,
        ),
      }))
    },
    [updateMorning],
  )

  const setMorningWeekNote = useCallback(
    (noteKey: string, text: string) => {
      const trimmed = text.trim().slice(0, WEEK_NOTE_MAX_LENGTH)
      updateMorning((prev) => {
        if ((prev.weekNotes[noteKey]?.text ?? '') === trimmed) return prev
        return {
          ...prev,
          weekNotes: {
            ...prev.weekNotes,
            [noteKey]: { text: trimmed, updatedAt: new Date().toISOString() },
          },
        }
      })
    },
    [updateMorning],
  )

  const updateMorningRoutine = useCallback(
    (
      id: MorningRoutineId,
      patch: Partial<Omit<MorningRoutineDef, 'id' | 'updatedAt'>>,
    ) => {
      updateMorning((prev) => ({
        ...prev,
        routines: {
          ...prev.routines,
          [id]: {
            ...prev.routines[id],
            ...patch,
            id,
            updatedAt: new Date().toISOString(),
          },
        },
      }))
    },
    [updateMorning],
  )

  const resetMorningRoutine = useCallback(
    (id: MorningRoutineId) => {
      updateMorning((prev) => ({
        ...prev,
        routines: {
          ...prev.routines,
          [id]: { ...defaultMorningRoutine(id), updatedAt: new Date().toISOString() },
        },
      }))
    },
    [updateMorning],
  )

  const setMorningAiReview = useCallback(
    (intervalDays: number, lastReviewAt: string) => {
      updateMorning((prev) => ({
        ...prev,
        aiReview: {
          intervalDays,
          lastReviewAt,
          updatedAt: new Date().toISOString(),
        },
      }))
    },
    [updateMorning],
  )

  const ingestRemoteRecipes = useCallback(
    (remote: Recipe[]) => {
      markCatalogSeeded()
      // An empty answer never wipes the copy on this device.
      setRecipes((prev) => (remote.length || !prev.length ? replaceLiveRecipes(remote) : prev))
      const fromRecipes = extractRecipeCategories(remote)
      if (fromRecipes.length > 0) {
        setFoodCategories((prev) => {
          const existing = new Set(prev.map((c) => c.label.toLowerCase()))
          const extras = fromRecipes
            .filter((label) => !existing.has(label.toLowerCase()))
            .map((label) => ({ id: uid(), label }))
          return extras.length ? [...prev, ...extras] : prev
        })
      }
      setRecipesSyncStatus('synced')
      setRecipesSyncError(null)
    },
    [setRecipes, setFoodCategories],
  )

  const syncRecipes = useCallback(async () => {
    if (!isRecipeBookConfigured) {
      const error = 'חסרים משתני סביבה של ספר המתכונים'
      setRecipesSyncStatus('error')
      setRecipesSyncError(error)
      console.error('[recipes] sync failed', error)
      return { ok: false, count: 0, error }
    }

    setRecipesSyncStatus('loading')
    setRecipesSyncError(null)
    try {
      const remote = await fetchRecipesFromSupabase()
      ingestRemoteRecipes(remote)
      return { ok: true, count: remote.length }
    } catch (err) {
      const error =
        err instanceof Error ? err.message : 'סנכרון המתכונים נכשל'
      console.error('[recipes] sync failed', err)
      setRecipesSyncStatus('error')
      setRecipesSyncError(error)
      return { ok: false, count: 0, error }
    }
  }, [ingestRemoteRecipes])

  useEffect(() => {
    void syncRecipes()
  }, [syncRecipes])

  useEffect(() => {
    return subscribeRecipesRealtime((event, row) => {
      setRecipes((prev) => applyRecipeRealtimeChange(prev, event, row))
      setRecipesSyncStatus('synced')
      setRecipesSyncError(null)
    })
  }, [setRecipes])

  useEffect(() => {
    void hydrateServingPresets()
  }, [])

  snapshotRef.current = {
    phase,
    goal,
    macroPresets,
    activeProgramId: activeProgram?.id ?? activeProgramId,
    workoutPrograms,
    workoutTemplates,
    consistencyDayMarks,
    consistencyWeekNotes,
    morningRoutine,
    skillTree,
    bodyLog,
    coach,
    customExercises,
    foodCategories,
    savedMeals,
    recipes,
    foodLogs,
    weightLogs,
    bodyMeasurements,
    profile,
    activityLogs,
    lifestyleLogs,
    routines,
    focusTracks,
  }

  const flushCloud = useCallback(
    async (
      reason: string,
      patch?: Partial<Omit<SyncedAppState, 'updatedAt'>>,
    ) => {
      const current = snapshotRef.current
      if (!current) return false
      const next = { ...current, ...patch }
      snapshotRef.current = next
      if ((isImportPending() || staleEditsRef.current) && !importMergedRef.current) {
        // Merged with the cloud first; the merge uploads the result.
        await hydrateRef.current?.('refetch')
        return false
      }
      const gen = dirtyGenRef.current
      setStateSyncStatus('syncing')
      const version = new Date().toISOString()
      rememberCloudVersion(version)
      const result = await pushAppState(next, version)
      if (result.ok) {
        uploadsRef.current += 1
        if (dirtyGenRef.current === gen) {
          localDirtyRef.current = false
          setUnsyncedEdits(false)
        }
        if (importMergedRef.current) {
          importMergedRef.current = false
          clearImportPending()
        }
        if (result.partialError) markSyncFailed(result.partialError)
        else markSynced()
      } else {
        console.error('[AppData] cloud flush failed', reason, result.error)
        importMergedRef.current = false
        staleEditsRef.current = true
        setUnsyncedEdits(true)
        const message = result.error ?? 'סנכרון הענן נכשל'
        markSyncFailed(message)
        setLastSyncNotice({ type: 'error', message })
      }
      return result.ok
    },
    [markSynced, markSyncFailed],
  )

  flushCloudRef.current = flushCloud

  const scheduleFlush = useCallback(
    (reason: string, patch?: Partial<Omit<SyncedAppState, 'updatedAt'>>) => {
      markDirty()
      if (patch && snapshotRef.current) {
        snapshotRef.current = { ...snapshotRef.current, ...patch }
      }
      window.clearTimeout(flushTimerRef.current)
      flushTimerRef.current = window.setTimeout(() => {
        void flushCloud(reason)
      }, 120)
    },
    [flushCloud, markDirty],
  )

  const flushCloudNow = useCallback(
    (reason = 'flush-now') => {
      window.clearTimeout(flushTimerRef.current)
      return flushCloud(reason)
    },
    [flushCloud],
  )

  const persistExerciseDefaults = useCallback(
    async (
      exerciseName: string,
      values: ExerciseDefaultValues,
      opts?: { blockId?: string | null },
    ): Promise<ExerciseDefaultsWriteResult> => {
      const name = exerciseName.trim()
      if (!name) return { ok: false, error: 'שם התרגיל חסר' }

      // One timestamp for the global row and the block-specific row.
      const updatedAt = new Date().toISOString()
      const row = storedDefaultsFromValues(name, values, updatedAt)
      const rows = opts?.blockId
        ? [row, storedDefaultsFromValues(name, values, updatedAt, opts.blockId)]
        : [row]
      rememberExerciseDefaults(Object.fromEntries(rows.map((r) => [r.exerciseKey, r])))
      markDirty()

      // Mirror onto every copy of this exercise (all weekdays, all programs, and
      // library templates). The full map keeps each block's own row in front.
      const map = exerciseDefaultsRef.current
      const nextPrograms = applyStoredDefaultsToPrograms(workoutPrograms, map)
        .programs.map(normalizeWorkoutProgram)
      const nextTemplates = applyStoredDefaultsToTemplates(workoutTemplates, map)
        .templates

      setWorkoutPrograms(nextPrograms)
      setWorkoutTemplates(nextTemplates)
      if (snapshotRef.current) {
        snapshotRef.current = {
          ...snapshotRef.current,
          workoutPrograms: nextPrograms,
          workoutTemplates: nextTemplates,
        }
      }

      window.clearTimeout(flushTimerRef.current)
      const [tableResult, blobOk] = await Promise.all([
        pushExerciseDefaults(rows),
        flushCloud('persist-exercise-defaults', {
          workoutPrograms: nextPrograms,
          workoutTemplates: nextTemplates,
        }),
      ])
      if (tableResult.ok) return tableResult
      if (blobOk) {
        console.warn(
          '[AppData] exercise_defaults upsert failed; defaults kept in app_state only',
          tableResult.error,
        )
        return { ok: true }
      }
      setLastSyncNotice({ type: 'error', message: tableResult.error })
      return tableResult
    },
    [
      flushCloud,
      markDirty,
      rememberExerciseDefaults,
      setWorkoutPrograms,
      setWorkoutTemplates,
      workoutPrograms,
      workoutTemplates,
    ],
  )

  const persistExerciseNote = useCallback(
    async (exerciseName: string, notes: string): Promise<ExerciseDefaultsWriteResult> => {
      const name = exerciseName.trim()
      if (!name) return { ok: false, error: 'שם התרגיל חסר' }

      const row = storedNotesRow(
        name,
        notes,
        exerciseDefaultsRef.current[exerciseDefaultsKey(name)],
      )
      const single: ExerciseDefaultsMap = { [row.exerciseKey]: row }
      rememberExerciseDefaults(single)
      markDirty()

      const nextPrograms = applyExerciseNotesToPrograms(workoutPrograms, single)
        .programs.map(normalizeWorkoutProgram)
      const nextTemplates = applyExerciseNotesToTemplates(workoutTemplates, single)
        .templates

      setWorkoutPrograms(nextPrograms)
      setWorkoutTemplates(nextTemplates)
      if (snapshotRef.current) {
        snapshotRef.current = {
          ...snapshotRef.current,
          workoutPrograms: nextPrograms,
          workoutTemplates: nextTemplates,
        }
      }

      window.clearTimeout(flushTimerRef.current)
      const [tableResult, blobOk] = await Promise.all([
        pushExerciseNotes(row),
        flushCloud('persist-exercise-note', {
          workoutPrograms: nextPrograms,
          workoutTemplates: nextTemplates,
        }),
      ])
      if (tableResult.ok) return tableResult
      if (blobOk) {
        console.warn(
          '[AppData] exercise note upsert failed; note kept in app_state only',
          tableResult.error,
        )
        return { ok: true }
      }
      setLastSyncNotice({ type: 'error', message: tableResult.error })
      return tableResult
    },
    [
      flushCloud,
      markDirty,
      rememberExerciseDefaults,
      setWorkoutPrograms,
      setWorkoutTemplates,
      workoutPrograms,
      workoutTemplates,
    ],
  )

  // Seed the Block 1 / Block 2 coaching notes and mirror saved notes onto every
  // copy of an exercise (idempotent: only writes when a note actually differs).
  useEffect(() => {
    const programs = applyExerciseNotesToPrograms(workoutPrograms, exerciseDefaults)
    if (programs.changed) setWorkoutPrograms(programs.programs)
    const templates = applyExerciseNotesToTemplates(workoutTemplates, exerciseDefaults)
    if (templates.changed) setWorkoutTemplates(templates.templates)
  }, [exerciseDefaults, setWorkoutPrograms, setWorkoutTemplates, workoutPrograms, workoutTemplates])

  const applyRemoteState = useCallback(
    (remote: SyncedAppState) => {
      // Unsynced local edits (pushed right after this pull) beat whole-list
      // remote snapshots; per-item stamped state is merged either way.
      const keepLocal = localDirtyRef.current
      skipNextPush.current = true
      const seedGoals =
        needsPlanSeed() ||
        isStaleMasterPlanGoal(remote.goal) ||
        isStaleBulkMacros(remote.macroPresets)
      if (seedGoals || !keepLocal) {
        setPhaseState(seedGoals ? DEFAULT_PHASE : remote.phase)
        setGoal(normalizeGoal(seedGoals ? DEFAULT_GOAL : remote.goal))
        setMacroPresets(seedGoals ? DEFAULT_PHASE_MACROS : remote.macroPresets)
      }
      if (seedGoals) skipNextPush.current = false
      const remotePlan = {
        programs: (remote.workoutPrograms ?? []).map(normalizeWorkoutProgram),
        templates:
          remote.workoutTemplates ??
          readStored<WorkoutTemplate[]>(TEMPLATES_KEY, []),
        activeProgramId: remote.activeProgramId,
      }
      const remoteStale = isStalePlan(remotePlan)
      const basePlan = remoteStale
        ? ensureOfficialPlan(remotePlan)
        : {
            ...remotePlan,
            programs: backfillProgramMedia(remotePlan.programs),
            activeProgramId:
              remotePlan.activeProgramId || remotePlan.programs[0]?.id || '',
          }
      const patched = replaceSingleLegWallSitInPlan(basePlan)
      // Official Block 3 week + Pull 3 / Push 3 prescription (once per account, rxRev).
      const rx = applyBlock3Prescription(patched)
      const activePlan = withDefaultBlockActive(rx)
      // Saved exercise defaults (own table, row-level upserts) always win over a
      // program blob that another device pushed from a stale snapshot.
      const healedPrograms = applyStoredDefaultsToPrograms(
        activePlan.programs,
        exerciseDefaultsRef.current,
      )
      const healedTemplates = applyStoredDefaultsToTemplates(
        activePlan.templates,
        exerciseDefaultsRef.current,
      )
      const plan = {
        ...activePlan,
        programs: healedPrograms.programs,
        templates: healedTemplates.templates,
      }
      if (
        remoteStale ||
        patched.changed ||
        rx.changed ||
        healedPrograms.changed ||
        healedTemplates.changed ||
        plan.activeProgramId !== remotePlan.activeProgramId
      ) {
        skipNextPush.current = false
      }
      // Never clobber in-flight local plan edits (e.g. "save as default") with a
      // stale remote pull — flush first via hydrate, then adopt remote.
      if (plan.programs.length && !localDirtyRef.current) {
        setWorkoutPrograms(plan.programs)
        setActiveProgramIdState(plan.activeProgramId)
      }
      if (
        (remote.workoutTemplates || patched.changed || rx.changed || healedTemplates.changed) &&
        !localDirtyRef.current
      ) {
        setWorkoutTemplates(plan.templates)
      }
      if (remote.consistencyDayMarks && !keepLocal) {
        setConsistencyDayMarks(remote.consistencyDayMarks)
      }
      if (remote.consistencyWeekNotes) {
        const remoteNotes = remote.consistencyWeekNotes
        setConsistencyWeekNotes((local) => mergeWeekNotes(local, remoteNotes))
      }
      if (remote.morningRoutine) {
        const remoteMorning = remote.morningRoutine
        setMorningRoutineRaw((local) =>
          mergeMorningState(normalizeMorningState(local), remoteMorning),
        )
      }
      if (remote.skillTree) {
        const remoteTree = remote.skillTree
        setSkillTreeRaw((local) => mergeSkillTree(normalizeSkillTree(local), remoteTree))
      }
      if (remote.bodyLog) {
        const remoteLog = remote.bodyLog
        setBodyLogRaw((local) => mergeBodyLog(normalizeBodyLog(local), remoteLog))
      }
      if (remote.coach) {
        const remoteCoach = remote.coach
        setCoachRaw((local) => mergeCoach(normalizeCoach(local), remoteCoach))
      }
      if (remote.customExercises) {
        const remoteLibrary = remote.customExercises
        setCustomExercisesRaw((local) =>
          mergeCustomExercises(normalizeCustomExercises(local), remoteLibrary),
        )
      }
      if (remote.foodCategories !== undefined && remote.foodCategories.length && !keepLocal) {
        setFoodCategories(remote.foodCategories)
      }
      if (remote.savedMeals !== undefined) {
        setSavedMeals((local) => {
          const remoteMeals = remote.savedMeals ?? []
          if (remoteMeals.length === 0 && local.length > 0) {
            skipNextPush.current = false
            localDirtyRef.current = true
            return mergeSavedMeals(local)
          }
          markCatalogSeeded()
          return mergeSavedMeals(
            localDirtyRef.current
              ? unionById(local, remoteMeals)
              : unionById(remoteMeals, local),
          )
        })
      } else if (needsCatalogSeed()) {
        setSavedMeals((prev) => seedSavedMealsIfEmpty(prev))
        markCatalogSeeded()
      }
      // Recipe book is owned by the live recipe-book `recipes` table, not app_state.
      if (remote.foodLogs !== undefined) {
        setFoodLogs((local) => {
          if (shouldKeepLocalList(local, remote.foodLogs, localDirtyRef.current)) {
            skipNextPush.current = false
            localDirtyRef.current = true
            return local
          }
          return remote.foodLogs ?? local
        })
      }
      if (remote.weightLogs !== undefined && !keepLocal) {
        const nextWeights = applySeedWeightLogs(
          [...remote.weightLogs].sort((a, b) =>
            a.loggedAt.localeCompare(b.loggedAt),
          ),
        )
        if (nextWeights.length !== (remote.weightLogs?.length ?? 0)) {
          skipNextPush.current = false
        }
        setWeightLogs(nextWeights)
      }
      if (remote.bodyMeasurements !== undefined) {
        setBodyMeasurements((local) =>
          unionBodyMeasurements(local, remote.bodyMeasurements),
        )
      }
      if (remote.profile && !keepLocal) {
        const remoteProfile = remote.profile
        setProfileRaw((localRaw) => {
          const local = normalizeProfile(localRaw)
          // The measurement reminder is last-write-wins on its own stamp too.
          const withBodyCheck = (merged: UserProfile): UserProfile =>
            (local.bodyCheckUpdatedAt ?? '') > (remoteProfile.bodyCheckUpdatedAt ?? '')
              ? normalizeProfile({
                  ...merged,
                  bodyCheckIntervalDays: local.bodyCheckIntervalDays,
                  bodyCheckAnchorAt: local.bodyCheckAnchorAt,
                  bodyCheckUpdatedAt: local.bodyCheckUpdatedAt,
                })
              : merged
          const localStamp = local.aiCheckinUpdatedAt ?? ''
          const remoteStamp = remoteProfile.aiCheckinUpdatedAt ?? ''
          // The AI cycle (interval + anchor) is last-write-wins on its own stamp,
          // so a stale pull can never move the anchor or the interval.
          if (localStamp > remoteStamp) {
            return withBodyCheck(normalizeProfile({
              ...remoteProfile,
              aiCheckinIntervalDays: local.aiCheckinIntervalDays,
              lastAiExportAt: local.lastAiExportAt,
              aiCheckinUpdatedAt: local.aiCheckinUpdatedAt,
            }))
          }
          if (remoteStamp) return withBodyCheck(normalizeProfile(remoteProfile))
          // Legacy rows without a stamp: keep the newest known anchor.
          return withBodyCheck(normalizeProfile({
            ...remoteProfile,
            lastAiExportAt: latestDateKey(
              remoteProfile.lastAiExportAt,
              local.lastAiExportAt,
              readLastAiExportAt(),
            ),
          }))
        })
      }
      if (remote.activityLogs !== undefined && !keepLocal) {
        setActivityLogs(remote.activityLogs)
      }
      if (remote.lifestyleLogs !== undefined && !keepLocal) {
        setLifestyleLogs(remote.lifestyleLogs)
      }
      if (remote.routines !== undefined && !keepLocal) {
        setRoutines(
          sortRoutines(
            (remote.routines ?? [])
              .map((row) => normalizeRoutine(row))
              .filter((row): row is Routine => Boolean(row)),
          ),
        )
      }
      if (remote.focusTracks !== undefined) {
        setFocusTracks((local) =>
          mergeFocusTracks(local, remote.focusTracks ?? []),
        )
      }
    },
    [
      setPhaseState,
      setGoal,
      setMacroPresets,
      setWorkoutPrograms,
      setActiveProgramIdState,
      setWorkoutTemplates,
      setConsistencyDayMarks,
      setConsistencyWeekNotes,
      setMorningRoutineRaw,
      setSkillTreeRaw,
      setBodyLogRaw,
      setCoachRaw,
      setCustomExercisesRaw,
      setFoodCategories,
      setSavedMeals,
      setRecipes,
      setFoodLogs,
      setWeightLogs,
      setBodyMeasurements,
      setProfileRaw,
      setActivityLogs,
      setLifestyleLogs,
      setRoutines,
      setFocusTracks,
    ],
  )

  const addQuickSet = useCallback(
    (entry: Omit<SetLog, 'id' | 'loggedAt'>) => {
      const at = new Date().toISOString()
      const id = uid()
      updateCoach((prev) => ({
        ...prev,
        quickSets: { ...prev.quickSets, [id]: { set: { ...entry, id, loggedAt: at }, updatedAt: at } },
      }))
    },
    [updateCoach],
  )
  const clearSyncNotice = useCallback(() => setLastSyncNotice(null), [])
  const reportSyncError = useCallback((message: string) => {
    markSyncFailed(message)
    setLastSyncNotice({ type: 'error', message })
  }, [markSyncFailed])

  const syncNow = useCallback(async () => {
    const local = snapshotRef.current
    if (!local) {
      const message = 'אין נתונים מקומיים לסנכרון'
      setLastSyncNotice({ type: 'error', message })
      window.alert(message)
      return { ok: false, uploaded: 0, error: message }
    }

    if ((isImportPending() || staleEditsRef.current) && !importMergedRef.current) {
      await hydrateRef.current?.('refetch')
      return { ok: true, uploaded: 0 }
    }

    setStateSyncStatus('syncing')
    const remote = await pullAppState()
    const nextFoodLogs = unionById(local.foodLogs, remote?.foodLogs)
    const nextSavedMeals = unionById(local.savedMeals, remote?.savedMeals)
    const nextRecipes = replaceLiveRecipes(local.recipes ?? [])
    const nextBodyMeasurements = unionBodyMeasurements(
      local.bodyMeasurements,
      remote?.bodyMeasurements,
    )
    const uploaded =
      countNewById(local.foodLogs, remote?.foodLogs) +
      countNewById(local.savedMeals, remote?.savedMeals) +
      countNewById(local.recipes, remote?.recipes)
    const merged = {
      ...local,
      foodLogs: nextFoodLogs,
      savedMeals: nextSavedMeals,
      recipes: nextRecipes,
      bodyMeasurements: nextBodyMeasurements,
    }
    snapshotRef.current = merged
    skipNextPush.current = true
    setFoodLogs(nextFoodLogs)
    setSavedMeals(nextSavedMeals)
    setRecipes(nextRecipes)
    setBodyMeasurements(nextBodyMeasurements)

    const version = new Date().toISOString()
    rememberCloudVersion(version)
    const result = await pushAppState(merged, version)
    if (result.ok) uploadsRef.current += 1
    if (!result.ok) {
      const message = result.error ?? 'ה-upsert לענן נכשל'
      markSyncFailed(message)
      setLastSyncNotice({ type: 'error', message })
      window.alert(message)
      return { ok: false, uploaded: 0, error: message }
    }

    if (!isMobileClient() && remote) {
      applyRemoteState({
        ...remote,
        foodLogs: nextFoodLogs,
        savedMeals: nextSavedMeals,
        recipes: nextRecipes,
        bodyMeasurements: nextBodyMeasurements,
      })
    }

    localDirtyRef.current = false
    setUnsyncedEdits(false)
    if (result.partialError) markSyncFailed(result.partialError)
    else markSynced()
    const written = result.foodLogs + result.savedMeals + result.recipes
    const shown = Math.max(uploaded, written, nextFoodLogs.length)
    const message = `סונכרן בהצלחה! הועלו ${shown} רשומות לענן`
    setLastSyncNotice({ type: 'ok', message })
    return { ok: true, uploaded: shown }
  }, [applyRemoteState, markSynced, markSyncFailed, setFoodLogs, setSavedMeals, setRecipes, setBodyMeasurements])

  const hydrateFromCloud = useCallback(
    async (reason: 'load' | 'refetch') => {
      let importing = (isImportPending() || staleEditsRef.current) && !importMergedRef.current
      // The cloud is read first: pushing now would replace newer cloud data.
      if (localDirtyRef.current && !importing) {
        await flushCloud(`before-${reason}`)
      }
      const uploadsBefore = uploadsRef.current
      const read = (readsRef.current += 1)
      const [remote, remoteDefaults] = await Promise.all([
        pullAppState(),
        pullExerciseDefaults(),
      ])
      if (readsRef.current !== read) return
      if (uploadsRef.current !== uploadsBefore) {
        // This device saved while the read was on its way: read again, never go back.
        await hydrateRef.current?.(reason)
        return
      }
      // Something may have been entered while the first read was on its way.
      if (staleEditsRef.current && !importMergedRef.current) importing = true
      if (importing && remoteDefaults) {
        const cloud = remoteDefaults
        const own = Object.values(exerciseDefaultsRef.current)
        const sets = own.filter((r) => !r.notesOnly && r.updatedAt > (cloud[r.exerciseKey]?.updatedAt ?? ''))
        if (sets.length) void pushExerciseDefaults(sets)
        for (const r of own) {
          if ((r.notesUpdatedAt ?? '') > (cloud[r.exerciseKey]?.notesUpdatedAt ?? '')) void pushExerciseNotes(r)
        }
      }
      if (remoteDefaults) rememberExerciseDefaults(remoteDefaults)
      if (!remote) {
        if (
          reason === 'load' &&
          (needsPlanSeed() ||
            isStaleMasterPlanGoal(readStored<GoalSettings>('tn.goal.v2', DEFAULT_GOAL)) ||
            isStaleBulkMacros(
              readStored<PhaseMacroPresets>('tn.macroPresets.v1', DEFAULT_PHASE_MACROS),
            ))
        ) {
          setPhaseState(DEFAULT_PHASE)
          setGoal(DEFAULT_GOAL)
          setMacroPresets(DEFAULT_PHASE_MACROS)
          markPlanSeeded()
        }
        if (reason === 'load' && needsCatalogSeed()) {
          setSavedMeals((prev) => seedSavedMealsIfEmpty(prev))
          setFocusTracks((prev) => seedFocusTracksIfEmpty(prev))
          markCatalogSeeded()
        }
        hydratedRef.current = true
        if (importing && (await isCloudEmpty())) {
          importMergedRef.current = true
          await flushCloud('import-restore')
          return
        }
        if (isSupabaseConfigured) markSyncFailed('לא הצלחתי לקרוא את הנתונים מהענן')
        return
      }
      const local = snapshotRef.current
      if (importing && local) {
        hydratedRef.current = true
        staleEditsRef.current = false
        importMergedRef.current = true
        if (!isImportPending() && isOwnCloudVersion(remote.updatedAt)) {
          // Nobody else wrote since this device's last sync: its edits are simply newer.
          await flushCloud('earlier-edits')
          return
        }
        localDirtyRef.current = false
        applyRemoteState((isImportPending() ? null : applyEditsToCloud(remote, local)) ?? addRestoredToRemote(remote, local))
        void uploadCustomIsraeliFoods()
        // The state-change effect uploads the result once it has rendered.
        skipNextPush.current = false
        return
      }
      rememberCloudVersion(remote.updatedAt)
      applyRemoteState(remote)
      if (
        needsPlanSeed() ||
        isStaleMasterPlanGoal(remote.goal) ||
        isStaleBulkMacros(remote.macroPresets)
      ) {
        markPlanSeeded()
      }
      hydratedRef.current = true
      if (localDirtyRef.current) {
        await flushCloud('hydrate-adopt-local-nutrition')
        return
      }
      markSynced()
    },
    [
      applyRemoteState,
      flushCloud,
      markSynced,
      markSyncFailed,
      rememberExerciseDefaults,
      setPhaseState,
      setGoal,
      setMacroPresets,
      setProfileRaw,
      setWeightLogs,
    ],
  )

  hydrateRef.current = hydrateFromCloud

  // Both sides agree now: later edits are measured against this state.
  useEffect(() => {
    if (lastSyncOkAt && hydratedRef.current && !localDirtyRef.current && snapshotRef.current) saveSyncBase(snapshotRef.current)
  }, [lastSyncOkAt])

  useEffect(() => {
    let cancelled = false
    void hydrateFromCloud('load').then(() => {
      if (cancelled) return
    })
    return () => {
      cancelled = true
    }
  }, [hydrateFromCloud])

  useEffect(() => {
    const refetch = () => {
      if (!hydratedRef.current) return
      void hydrateFromCloud('refetch')
      void syncRecipes()
    }
    const stopRealtime = subscribeSharedSync(refetch, 'app-state')
    const stopResume = onWindowResume(refetch)
    return () => {
      stopRealtime()
      stopResume()
    }
  }, [hydrateFromCloud, syncRecipes])

  // An entry typed before the first cloud read finished (slow network, offline)
  // is an unsynced edit like any other: the read must be merged with it, not replace it.
  const openedWithRef = useRef<readonly unknown[] | null>(null)
  useEffect(() => {
    const now = [
      phase,
      goal,
      macroPresets,
      activeProgramId,
      workoutPrograms,
      workoutTemplates,
      consistencyDayMarks,
      foodCategories,
      savedMeals,
      foodLogs,
      weightLogs,
      profile,
      activityLogs,
      lifestyleLogs,
      routines,
      focusTracks,
    ]
    const openedWith = (openedWithRef.current ??= now)
    if (hydratedRef.current || !hasSyncBase()) return
    // Startup clean-up may replace a value with an equal copy: only new content counts.
    if (now.every((value, i) => value === openedWith[i] || JSON.stringify(value) === JSON.stringify(openedWith[i]))) return
    staleEditsRef.current = true
    setUnsyncedEdits(true)
  }, [
    phase,
    goal,
    macroPresets,
    activeProgramId,
    workoutPrograms,
    workoutTemplates,
    consistencyDayMarks,
    foodCategories,
    savedMeals,
    foodLogs,
    weightLogs,
    profile,
    activityLogs,
    lifestyleLogs,
    routines,
    focusTracks,
  ])

  useEffect(() => {
    if (!hydratedRef.current) return
    if (skipNextPush.current) {
      skipNextPush.current = false
      return
    }
    scheduleFlush('state-change')
  }, [
    phase,
    goal,
    macroPresets,
    activeProgramId,
    workoutPrograms,
    workoutTemplates,
    consistencyDayMarks,
    consistencyWeekNotes,
    morningRoutine,
    skillTree,
    bodyLog,
    coach,
    customExercises,
    foodCategories,
    savedMeals,
    recipes,
    foodLogs,
    weightLogs,
    bodyMeasurements,
    profile,
    activityLogs,
    lifestyleLogs,
    routines,
    focusTracks,
    scheduleFlush,
  ])

  const addSetLog = useCallback(
    (entry: Omit<SetLog, 'id' | 'loggedAt'> & { loggedAt?: string }) => {
      setSetLogs((prev) => [
        ...prev,
        { ...entry, id: uid(), loggedAt: entry.loggedAt ?? new Date().toISOString() },
      ])
    },
    [setSetLogs],
  )

  const addWeight = useCallback(
    (input: {
      weightKg: number
      bodyFatPct?: number | null
      note?: string
      loggedAt?: string
    }) => {
      setWeightLogs((prev) => [
        ...prev,
        {
          id: uid(),
          weightKg: input.weightKg,
          bodyFatPct: input.bodyFatPct ?? null,
          note: input.note,
          loggedAt: toLoggedAt(input.loggedAt),
        },
      ])
    },
    [setWeightLogs],
  )

  /** Apply a weigh-in edit and flush right away so a cloud pull cannot revert it. */
  const commitWeightLogs = useCallback(
    (reason: string, fn: (prev: WeightEntry[]) => WeightEntry[]) => {
      setWeightLogs((prev) => {
        const next = fn(prev)
        if (next !== prev) scheduleFlush(reason, { weightLogs: next })
        return next
      })
    },
    [setWeightLogs, scheduleFlush],
  )

  const updateWeight = useCallback(
    (id: string, patch: { weightKg?: number; loggedAt?: string }) => {
      commitWeightLogs('updateWeight', (prev) =>
        prev.map((e) => {
          if (e.id !== id) return e
          const weightKg =
            patch.weightKg != null && patch.weightKg > 0 ? patch.weightKg : e.weightKg
          // Same local day keeps the original timestamp; a new day lands at local noon.
          const loggedAt =
            !patch.loggedAt || patch.loggedAt === weightEntryDateKey(e)
              ? e.loggedAt
              : toLoggedAt(patch.loggedAt)
          return { ...e, weightKg, loggedAt }
        }),
      )
    },
    [commitWeightLogs],
  )

  const deleteWeight = useCallback(
    (id: string) => {
      commitWeightLogs('deleteWeight', (prev) =>
        prev.some((e) => e.id === id) ? prev.filter((e) => e.id !== id) : prev,
      )
    },
    [commitWeightLogs],
  )

  const restoreWeight = useCallback(
    (entry: WeightEntry) => {
      commitWeightLogs('restoreWeight', (prev) =>
        prev.some((e) => e.id === entry.id) ? prev : [...prev, entry],
      )
    },
    [commitWeightLogs],
  )

  const importBodyMeasurementsHistory = useCallback(
    (rows: BodyMeasurement[]) => {
      let added = 0
      setBodyMeasurements((prev) => {
        const next = unionBodyMeasurements(prev, rows)
        added = Math.max(0, next.length - prev.length)
        if (added > 0) {
          scheduleFlush('importBodyMeasurements', { bodyMeasurements: next })
          void pushBodyMeasurements(next)
        }
        return next
      })
      return added
    },
    [setBodyMeasurements, scheduleFlush],
  )

  const addBodyFat = useCallback(
    (input: { bodyFatPct: number; loggedAt?: string }) => {
      const loggedAt = toLoggedAt(input.loggedAt)
      const day = loggedAt.slice(0, 10)
      setWeightLogs((prev) => {
        const sameDay = [...prev]
          .reverse()
          .find((e) => e.loggedAt.startsWith(day))
        if (sameDay) {
          return prev.map((e) =>
            e.id === sameDay.id
              ? { ...e, bodyFatPct: input.bodyFatPct }
              : e,
          )
        }
        const lastWeight =
          [...prev].reverse().find((e) => e.weightKg > 0)?.weightKg ?? 0
        return [
          ...prev,
          {
            id: uid(),
            weightKg: lastWeight,
            bodyFatPct: input.bodyFatPct,
            loggedAt,
            note: lastWeight > 0 ? undefined : 'מדידת שומן',
          },
        ]
      })
    },
    [setWeightLogs],
  )

  const addFood = useCallback(
    (entry: Omit<FoodLogEntry, 'id' | 'loggedAt'>) => {
      setFoodLogs((prev) => {
        const next = [
          ...prev,
          { ...entry, id: uid(), loggedAt: new Date().toISOString() },
        ]
        scheduleFlush('addFood', { foodLogs: next })
        return next
      })
    },
    [setFoodLogs, scheduleFlush],
  )

  const updateFood = useCallback(
    (id: string, patch: Partial<Omit<FoodLogEntry, 'id' | 'loggedAt'>>) => {
      setFoodLogs((prev) => {
        const next = prev.map((f) => (f.id === id ? { ...f, ...patch } : f))
        scheduleFlush('updateFood', { foodLogs: next })
        return next
      })
    },
    [setFoodLogs, scheduleFlush],
  )

  const deleteFood = useCallback(
    (id: string) => {
      setFoodLogs((prev) => {
        const next = prev.filter((f) => f.id !== id)
        scheduleFlush('deleteFood', { foodLogs: next })
        return next
      })
    },
    [setFoodLogs, scheduleFlush],
  )

  const addSavedMeal = useCallback(
    (meal: Omit<SavedMeal, 'id'>) => {
      setSavedMeals((prev) => {
        const next: SavedMeal[] = [
          ...prev,
          { ...meal, kind: meal.kind ?? 'item', id: uid() },
        ]
        scheduleFlush('addSavedMeal', { savedMeals: next })
        return next
      })
    },
    [setSavedMeals, scheduleFlush],
  )

  const updateSavedMeal = useCallback(
    (id: string, patch: Partial<SavedMeal>) => {
      setSavedMeals((prev) => {
        const next = prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
        scheduleFlush('updateSavedMeal', { savedMeals: next })
        return next
      })
    },
    [setSavedMeals, scheduleFlush],
  )

  const deleteSavedMeal = useCallback(
    (id: string) => {
      setSavedMeals((prev) => {
        const next = prev.filter((m) => m.id !== id)
        scheduleFlush('deleteSavedMeal', { savedMeals: next })
        return next
      })
    },
    [setSavedMeals, scheduleFlush],
  )

  const addRecipe = useCallback(
    (recipe: Omit<Recipe, 'id'>) => {
      setRecipes((prev) => {
        const next = [...prev, { ...recipe, id: uid() }]
        scheduleFlush('addRecipe', { recipes: next })
        return next
      })
    },
    [setRecipes, scheduleFlush],
  )

  const importMealsAndRecipes = useCallback(
    (
      meals: SavedMeal[],
      nextRecipes: Recipe[],
      measurements?: BodyMeasurement[],
    ) => {
      if (meals.length) {
        setSavedMeals((prev) => {
          const next: SavedMeal[] = unionById(
            prev,
            meals.map((m) => ({
              ...m,
              kind: m.kind === 'item' ? ('item' as const) : ('meal' as const),
            })),
          )
          scheduleFlush('importMeals', { savedMeals: next })
          return next
        })
      }
      if (nextRecipes.length) {
        setRecipes((prev) => {
          const next = unionById(prev, nextRecipes)
          scheduleFlush('importRecipes', { recipes: next })
          return next
        })
      }
      if (measurements?.length) {
        importBodyMeasurementsHistory(measurements)
      }
    },
    [
      setSavedMeals,
      setRecipes,
      scheduleFlush,
      importBodyMeasurementsHistory,
    ],
  )

  const logSavedMeal = useCallback(
    (mealId: string) => {
      const meal = savedMeals.find((m) => m.id === mealId)
      if (!meal) return false
      addFood({
        name: meal.name,
        grams: 1,
        calories: meal.calories,
        protein: meal.protein,
        carbs: meal.carbs,
        fats: meal.fats,
        source: 'saved-meal',
      })
      return true
    },
    [savedMeals, addFood],
  )

  const addRoutine = useCallback(
    (input: Omit<Routine, 'id' | 'createdAt' | 'completedDates'>) => {
      const created: Routine = {
        id: uid(),
        title: input.title.trim(),
        targetMinutes: Math.max(1, Math.round(input.targetMinutes) || 30),
        weeklyTargetDays: Math.min(
          7,
          Math.max(1, Math.round(input.weeklyTargetDays) || 4),
        ),
        timeOfDay: input.timeOfDay,
        completedDates: [],
        createdAt: new Date().toISOString(),
        timeframe: input.timeframe ?? 'forever',
        startsOn: input.startsOn,
        endsOn: input.endsOn ?? null,
        durationDays: input.durationDays ?? null,
        archivedAt: input.archivedAt ?? null,
      }
      const normalized = normalizeRoutine(created) ?? created
      setRoutines((prev) => sortRoutines([...prev, normalized]))
      void pushRoutines([normalized])
      return normalized
    },
    [setRoutines],
  )

  const updateRoutine = useCallback(
    (
      id: string,
      patch: Partial<Omit<Routine, 'id' | 'createdAt' | 'completedDates'>>,
    ) => {
      let updated: Routine | null = null
      setRoutines((prev) =>
        sortRoutines(
          prev.map((row) => {
            if (row.id !== id) return row
            const next =
              normalizeRoutine({ ...row, ...patch }) ?? {
                ...row,
                ...patch,
                title: patch.title?.trim() || row.title,
              }
            updated = next
            return next
          }),
        ),
      )
      if (updated) void pushRoutines([updated])
    },
    [setRoutines],
  )

  const deleteRoutine = useCallback(
    (id: string) => {
      setRoutines((prev) => prev.filter((row) => row.id !== id))
      void deleteRemoteRoutine(id)
    },
    [setRoutines],
  )

  const toggleRoutineDate = useCallback(
    (id: string, date: string) => {
      let updated: Routine | null = null
      setRoutines((prev) =>
        prev.map((row) => {
          if (row.id !== id) return row
          const next = {
            ...row,
            completedDates: toggleCompletedDate(row.completedDates, date),
          }
          updated = next
          return next
        }),
      )
      if (updated) void pushRoutines([updated])
    },
    [setRoutines],
  )

  const addFocusTrack = useCallback(
    (
      input: Omit<FocusTrack, 'id' | 'createdAt' | 'completedDates' | 'archivedAt'> & {
        archivedAt?: string | null
      },
    ) => {
      const created = newFocusTrack(input)
      setFocusTracks((prev) => sortFocusTracks([...prev, created]))
      return created
    },
    [setFocusTracks],
  )

  const updateFocusTrack = useCallback(
    (id: string, patch: Partial<Omit<FocusTrack, 'id' | 'createdAt'>>) => {
      setFocusTracks((prev) =>
        sortFocusTracks(
          prev.map((row) => {
            if (row.id !== id) return row
            return (
              normalizeFocusTrack({ ...row, ...patch }) ?? { ...row, ...patch }
            )
          }),
        ),
      )
    },
    [setFocusTracks],
  )

  const deleteFocusTrack = useCallback(
    (id: string) => {
      setFocusTracks((prev) => prev.filter((row) => row.id !== id))
    },
    [setFocusTracks],
  )

  const toggleFocusTrackDate = useCallback(
    (id: string, date: string) => {
      setFocusTracks((prev) =>
        prev.map((row) =>
          row.id === id
            ? {
                ...row,
                completedDates: toggleCompletedDate(row.completedDates, date),
              }
            : row,
        ),
      )
    },
    [setFocusTracks],
  )

  useEffect(() => {
    let cancelled = false
    setRoutines((local) =>
      sortRoutines(
        local
          .map((row) => normalizeRoutine(row))
          .filter((row): row is Routine => Boolean(row)),
      ),
    )
    void pullRoutines().then((remote) => {
      if (cancelled || !remote || remote.length === 0) return
      if (hydratedRef.current) return
      setRoutines(
        sortRoutines(
          remote
            .map((row) => normalizeRoutine(row))
            .filter((row): row is Routine => Boolean(row)),
        ),
      )
    })
    return () => {
      cancelled = true
    }
  }, [setRoutines])

  useEffect(() => {
    let cancelled = false
    void pullPhaseHistory().then((remote) => {
      if (cancelled || !remote) return
      setPhaseHistory((local) => {
        const remoteIds = new Set(remote.map((e) => e.id))
        const localOnly = local.filter((e) => !remoteIds.has(e.id))
        if (localOnly.length) void pushPhaseHistory(localOnly)
        return sortHistory([...remote, ...localOnly])
      })
    })
    return () => {
      cancelled = true
    }
  }, [setPhaseHistory])

  useEffect(() => {
    let cancelled = false
    void pullBodyMeasurements().then((remote) => {
      if (cancelled || !remote) return
      setBodyMeasurements((local) => {
        const merged = unionBodyMeasurements(local, remote)
        const remoteIds = new Set(remote.map((e) => e.id))
        const localOnly = local.filter((e) => !remoteIds.has(e.id))
        if (localOnly.length) void pushBodyMeasurements(localOnly)
        return sortBodyMeasurements(merged)
      })
    })
    return () => {
      cancelled = true
    }
  }, [setBodyMeasurements])

  const finishPhase = useCallback(
    (next: NewPhaseInput) => {
      const entry = createHistoryEntry(
        summarizePhase({
          phase,
          goal,
          macroTargets,
          weightLogs,
          foodLogs,
          cycleStartWeightKg: coach.cycle.startWeightKg,
          cycleTargetEndDate: coach.cycle.targetEndDate,
          cycleTargetWeightKg: phase === 'maintain' ? undefined : coach.cycle.targetWeightKg,
          bodyLog: bodyLogHistory,
        }),
      )
      setPhaseHistory((prev) => sortHistory([...prev, entry]))
      void pushPhaseHistory([entry])
      setMacroPresets((prev) => ({ ...prev, [next.phase]: next.macros }))
      setPhaseState(next.phase)
      const average = next.startWeightKg ?? sevenDayAverage(weightLogs, localDateKey()).avg
      const latestWeight = average != null ? Math.round(average * 10) / 10 : goal.startWeightKg
      const updatedAt = new Date().toISOString()
      updateCoach((prev) => {
        const startWeightKg = latestWeight ?? prev.cycle.startWeightKg
        return {
          ...prev,
          // Archived in the synced state in the same step that opens the new cycle.
          phases: { ...prev.phases, [entry.id]: { entry, updatedAt } },
          cycle: {
            ...prev.cycle,
            startWeightKg,
            targetWeightKg: next.targetWeightKg ?? startWeightKg,
            targetEndDate: next.targetEndDate,
            nextStep: CYCLE_NEXT_STEP[next.phase],
            updatedAt,
          },
        }
      })
      setGoal({
        ...goal,
        startDate: localDateKey(),
        totalDays: Math.max(1, daysBetween(localDateKey(), next.targetEndDate)),
        targetWeightKg: next.targetWeightKg,
        targetBodyFatPct: next.targetBodyFatPct,
        phaseName: next.phaseName?.trim() || CYCLE_NAME[next.phase],
        phaseNumber: (goal.phaseNumber || 1) + 1,
        startWeightKg: latestWeight ?? null,
      })
      return entry
    },
    [
      phase,
      goal,
      macroTargets,
      weightLogs,
      foodLogs,
      coach.cycle.startWeightKg,
      coach.cycle.targetWeightKg,
      coach.cycle.targetEndDate,
      bodyLogHistory,
      updateCoach,
      setPhaseHistory,
      setMacroPresets,
      setPhaseState,
      setGoal,
    ],
  )

  const deletePhaseHistory = useCallback(
    (id: string) => {
      setPhaseHistory((prev) => prev.filter((e) => e.id !== id))
      updateCoach((prev) => ({
        ...prev,
        phases: { ...prev.phases, [id]: { entry: null, updatedAt: new Date().toISOString() } },
      }))
      void deleteRemotePhaseHistory(id)
    },
    [setPhaseHistory, updateCoach],
  )

  const addActivityLog = useCallback(
    (
      entry: Omit<ActivityLog, 'id' | 'loggedAt'> & { loggedAt?: string },
    ) => {
      const sport = entry.sport.trim()
      if (!sport) return
      setActivityLogs((prev) => [
        ...prev,
        {
          ...entry,
          sport,
          id: uid(),
          loggedAt: entry.loggedAt ?? new Date().toISOString(),
        },
      ])
    },
    [setActivityLogs],
  )

  const deleteActivityLog = useCallback(
    (id: string) => {
      setActivityLogs((prev) => prev.filter((a) => a.id !== id))
    },
    [setActivityLogs],
  )

  const setLifestyleEntry = useCallback(
    (date: string, entry: LifestyleEntry) => {
      setLifestyleLogs((prev) => ({ ...prev, [date]: entry }))
    },
    [setLifestyleLogs],
  )

  const value = useMemo(
    () => ({
      phase,
      goal,
      setGoal,
      process: goal,
      setProcess: setGoal,
      macroPresets,
      setMacroPresets,
      macroTargets,
      setMacroTargets,
      setLogs,
      consistencyDayMarks,
      toggleConsistencyDay,
      setConsistencyDayMark,
      setWeekConsistencyCount,
      consistencyWeekNotes,
      setWeekNote,
      morningRoutine,
      setMorningCompletion,
      setEveningForearmsDone,
      updateEveningItem,
      setMorningWeekCount,
      setMorningWeekNote,
      updateMorningRoutine,
      resetMorningRoutine,
      setMorningAiReview,
      skillTree,
      updateSkillTree,
      bodyLog,
      bodyLogHistory,
      latestBody,
      updateBodyLog,
      coach,
      updateCoach,
      addQuickSet,
      weekStartsOn,
      setWeekStartsOn,
      reportSyncError,
      weightLogs,
      bodyMeasurements,
      importBodyMeasurementsHistory,
      foodLogs,
      routines,
      addRoutine,
      updateRoutine,
      deleteRoutine,
      toggleRoutineDate,
      focusTracks,
      addFocusTrack,
      updateFocusTrack,
      deleteFocusTrack,
      toggleFocusTrackDate,
      foodCategories,
      workoutPrograms,
      activeProgramId: activeProgram?.id ?? activeProgramId,
      activeProgram,
      openBlock,
      updateProgram,
      deleteProgram,
      workoutDays,
      setWorkoutDays,
      updateWorkoutDay,
      addExercise,
      updateExercise,
      exerciseDefaults,
      persistExerciseDefaults,
      persistExerciseNote,
      flushCloudNow,
      deleteExercise,
      removeDaySession,
      workoutTemplates,
      addWorkoutTemplate,
      updateWorkoutTemplate,
      saveWorkoutExerciseOrder,
      swapPlanExercise,
      customExercises,
      saveCustomExercise,
      deleteCustomExercise,
      deleteWorkoutTemplate,
      assignTemplateToDay,
      attachTemplateToDay,
      saveDayAsTemplate,
      setDayPlan,
      resetDayToOfficialPlan,
      savedMeals,
      addSavedMeal,
      updateSavedMeal,
      deleteSavedMeal,
      recipes,
      setRecipes,
      addRecipe,
      importMealsAndRecipes,
      recipesSyncStatus,
      recipesSyncError,
      ingestRemoteRecipes,
      syncRecipes,
      stateSyncStatus,
      lastSyncOkAt,
      syncError,
      lastSyncNotice,
      clearSyncNotice,
      syncNow,
      addSetLog,
      addWeight,
      updateWeight,
      deleteWeight,
      restoreWeight,
      addBodyFat,
      addFood,
      updateFood,
      deleteFood,
      logSavedMeal,
      profile,
      setProfile,
      activityLogs,
      addActivityLog,
      deleteActivityLog,
      lifestyleLogs,
      setLifestyleEntry,
      phaseHistory,
      finishPhase,
      deletePhaseHistory,
    }),
    [
      phase,
      goal,
      setGoal,
      macroPresets,
      setMacroPresets,
      macroTargets,
      setMacroTargets,
      setLogs,
      consistencyDayMarks,
      toggleConsistencyDay,
      setConsistencyDayMark,
      setWeekConsistencyCount,
      consistencyWeekNotes,
      setWeekNote,
      morningRoutine,
      setMorningCompletion,
      setEveningForearmsDone,
      updateEveningItem,
      setMorningWeekCount,
      setMorningWeekNote,
      updateMorningRoutine,
      resetMorningRoutine,
      setMorningAiReview,
      skillTree,
      updateSkillTree,
      bodyLog,
      bodyLogHistory,
      latestBody,
      updateBodyLog,
      coach,
      updateCoach,
      addQuickSet,
      weekStartsOn,
      setWeekStartsOn,
      reportSyncError,
      weightLogs,
      bodyMeasurements,
      importBodyMeasurementsHistory,
      foodLogs,
      routines,
      addRoutine,
      updateRoutine,
      deleteRoutine,
      toggleRoutineDate,
      focusTracks,
      addFocusTrack,
      updateFocusTrack,
      deleteFocusTrack,
      toggleFocusTrackDate,
      foodCategories,
      workoutPrograms,
      activeProgramId,
      activeProgram,
      openBlock,
      updateProgram,
      deleteProgram,
      workoutDays,
      setWorkoutDays,
      updateWorkoutDay,
      addExercise,
      updateExercise,
      exerciseDefaults,
      persistExerciseDefaults,
      persistExerciseNote,
      flushCloudNow,
      deleteExercise,
      removeDaySession,
      workoutTemplates,
      addWorkoutTemplate,
      updateWorkoutTemplate,
      saveWorkoutExerciseOrder,
      swapPlanExercise,
      customExercises,
      saveCustomExercise,
      deleteCustomExercise,
      deleteWorkoutTemplate,
      assignTemplateToDay,
      attachTemplateToDay,
      saveDayAsTemplate,
      setDayPlan,
      resetDayToOfficialPlan,
      savedMeals,
      addSavedMeal,
      updateSavedMeal,
      deleteSavedMeal,
      recipes,
      setRecipes,
      addRecipe,
      importMealsAndRecipes,
      recipesSyncStatus,
      recipesSyncError,
      ingestRemoteRecipes,
      syncRecipes,
      stateSyncStatus,
      lastSyncOkAt,
      syncError,
      lastSyncNotice,
      clearSyncNotice,
      syncNow,
      addSetLog,
      addWeight,
      updateWeight,
      deleteWeight,
      restoreWeight,
      addBodyFat,
      addFood,
      updateFood,
      deleteFood,
      logSavedMeal,
      profile,
      setProfile,
      activityLogs,
      addActivityLog,
      deleteActivityLog,
      lifestyleLogs,
      setLifestyleEntry,
      phaseHistory,
      finishPhase,
      deletePhaseHistory,
    ],
  )

  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  )
}

export function useAppData() {
  const ctx = useContext(AppDataContext)
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider')
  return ctx
}
