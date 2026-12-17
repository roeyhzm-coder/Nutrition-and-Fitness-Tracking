import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { CalendarRange, ChevronDown, ChevronLeft, GitBranch, Library, Pencil, Plus, Trash2, X } from 'lucide-react'
import { SkillTreePanel } from '../components/skills/SkillTreePanel'
import { SegmentedTabs, type SegmentedOption } from '../components/ui/SegmentedTabs'
import { PageHeader } from '../components/layout/PageHeader'
import { SetLogger } from '../components/workouts/SetLogger'
import { BlockArchive } from '../components/workouts/BlockArchive'
import { officialBlockForProgram } from '../data/workouts'
import { WorkoutLibrary } from '../components/workouts/WorkoutLibrary'
import { ActivityLogCard } from '../components/workouts/ActivityLogCard'
import {
  ExerciseDetails,
  PlanExerciseNotes,
  ExerciseFormFields,
  ExerciseMedia,
} from '../components/workouts/ExerciseFields'
import { Button } from '../components/ui/button'
import { IconButton } from '../components/ui/IconButton'
import { Modal } from '../components/ui/Modal'
import { useAppData } from '../context/AppDataContext'
import type { DaySession, Exercise, WorkoutDay } from '../lib/types'
import { dayAllExercises } from '../lib/types'
import { getSessionIntensityMeta } from '../lib/effortTags'
import { dayPlanLabel } from '../lib/weekPlan'
import { dayLineupWithSkills, focusSkillItems, skillItemSource, skillKindOfDay } from '../lib/skillWorkout'
import { StartWorkoutButton } from '../components/workouts/WeeklyPlanParts'
import { DayActionsMenu } from '../components/workouts/DayActionsMenu'
import { WorkoutHistoryCard } from '../components/workouts/WorkoutHistoryCard'
import { TodayWorkoutCard } from '../components/workouts/TodayWorkoutCard'
import { WeeklyPlanEditor } from '../components/workouts/WeeklyPlanEditor'
import { FocusTracksCard } from '../components/workouts/FocusTracksCard'
import { BlockWeekBanner } from '../components/workouts/BlockWeekBanner'
import { useTrainingSequence } from '../hooks/useTrainingSequence'
import { BlockStatusCard } from '../components/workouts/BlockStatusCard'
import {
  ExerciseLibrarySheet,
  ExerciseSwapSheet,
  SwapButton,
  useFlashToast,
} from '../components/workouts/ExerciseLibrarySheets'
import { type LibraryExercise } from '../data/exerciseLibrary'
import { useExerciseSwap } from '../components/workouts/useExerciseSwap'
import type { ExerciseForm } from '../lib/exerciseForm'
import {
  EMPTY_EXERCISE_FORM,
  exerciseToForm,
  formToExercise,
} from '../lib/exerciseForm'

type WorkoutsView = 'plan' | 'skills'

const VIEW_OPTIONS: readonly SegmentedOption<WorkoutsView>[] = [
  { id: 'plan', label: 'תוכנית אימונים', icon: <CalendarRange className="size-4" strokeWidth={2} /> },
  { id: 'skills', label: 'עץ מיומנויות', icon: <GitBranch className="size-4" strokeWidth={2} /> },
]

/** אימונים: workout plan (default) ⇄ skill tree, same sub-tab pattern as /tips. */
export function WorkoutsPage() {
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [hash])
  const view: WorkoutsView = params.get('view') === 'skills' ? 'skills' : 'plan'

  function select(next: WorkoutsView) {
    const nextParams = new URLSearchParams(params)
    if (next === 'plan') nextParams.delete('view')
    else nextParams.set('view', next)
    setParams(nextParams, { replace: true })
    window.scrollTo({ top: 0 })
  }

  const tabs = (
    <SegmentedTabs label="תצוגת אימונים" options={VIEW_OPTIONS} value={view} onChange={select} />
  )

  if (params.get('view') === 'blocks') {
    return (
      <>
        <PageHeader title="ארכיון בלוקים" />
        <div className="px-4 py-5">
          <BlockArchive onBack={() => select('plan')} />
        </div>
      </>
    )
  }
  if (view === 'skills') {
    return (
      <>
        <PageHeader title="אימונים" subtitle="עץ מיומנויות ואבני דרך" />
        <div className="space-y-5 px-4 py-5">
          {tabs}
          <SkillTreePanel />
          <FocusTracksCard />
        </div>
      </>
    )
  }
  return <WorkoutPlanView tabs={tabs} />
}

function WorkoutPlanView({ tabs }: { tabs: ReactNode }) {
  const {
    workoutDays,
    activeProgram,
    updateWorkoutDay,
    addExercise,
    updateExercise,
    deleteExercise,
    removeDaySession,
    addQuickSet,
    setDayPlan,
    resetDayToOfficialPlan,
    skillTree,
    morningRoutine,
    swapPlanExercise,
  } = useAppData()
  const flash = useFlashToast()
  const [libraryOpen, setLibraryOpen] = useState(false)
  /** Row whose "החלף" sheet is open: the exercise + the workout it belongs to. */
  const swapMemory = useExerciseSwap()
  const [swapTarget, setSwapTarget] = useState<{
    exercise: Exercise
    name: string
    workoutName: string
    sourceTemplateId?: string | null
    siblings: string[]
  } | null>(null)

  function openSwap(ex: Exercise, session?: DaySession) {
    if (!day) return
    setSwapTarget({
      exercise: ex,
      name: ex.name,
      workoutName: session ? session.name : day.focus || day.title,
      sourceTemplateId: session?.sourceTemplateId ?? null,
      siblings: (session ? session.exercises : day.exercises).map((e) => e.name),
    })
  }

  function pickSwap(item: LibraryExercise) {
    if (!swapTarget) return
    const res = swapPlanExercise({
      workoutName: swapTarget.workoutName,
      sourceTemplateId: swapTarget.sourceTemplateId,
      oldName: swapTarget.name,
      next: swapMemory.incoming(item),
      snapshot: swapTarget.exercise.fixedPrescription ? undefined : swapMemory.snapshot(swapTarget.exercise),
    })
    setSwapTarget(null)
    flash.show(
      res.replaced
        ? `הוחלף ל-${item.name} ✓`
        : res.duplicate
          ? `"${item.name}" כבר קיים באימון הזה`
          : 'לא נמצא תרגיל להחלפה',
    )
  }

  const { sequence, plan } = useTrainingSequence()
  /** Workout of today, else the one waiting next in the sequence. */
  const currentDayId = plan.day?.id ?? plan.next?.id ?? ''
  const [pickedDayId, setDayId] = useState<string | null>(null)
  const dayId = pickedDayId ?? currentDayId
  const day = workoutDays.find((d) => d.id === dayId) ?? workoutDays[0]
  const [activeExerciseId, setActiveExerciseId] = useState<string | null>(null)
  const [dayDetailsOpen, setDayDetailsOpen] = useState(false)
  const [editDayOpen, setEditDayOpen] = useState(false)
  const [editExercise, setEditExercise] = useState<Exercise | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [addSessionId, setAddSessionId] = useState<string | null>(null)
  const [librarySignal, setLibrarySignal] = useState(0)

  const [dayFocus, setDayFocus] = useState('')
  const [exForm, setExForm] = useState<ExerciseForm>(EMPTY_EXERCISE_FORM)

  useEffect(() => {
    setDayId(null)
    setActiveExerciseId(null)
    setDayDetailsOpen(false)
  }, [activeProgram?.id])

  useEffect(() => {
    setDayDetailsOpen(false)
    setActiveExerciseId(null)
  }, [dayId])

  const allExercises = useMemo(
    () => (day ? dayAllExercises(day) : []),
    [day],
  )
  // What the session will actually run: in-focus skill stages first (by template type).
  const lineup = useMemo(() => (day ? dayLineupWithSkills(day, skillTree) : []), [day, skillTree])
  const skillItems = useMemo(
    () => (day ? focusSkillItems(skillTree, skillKindOfDay(day)) : []),
    [day, skillTree],
  )

  const activeExercise =
    allExercises.find((e) => e.id === activeExerciseId) ?? null

  function openAddExercise(sessionId?: string | null) {
    setAddSessionId(sessionId ?? null)
    setEditExercise(null)
    setExForm(EMPTY_EXERCISE_FORM)
    setAddOpen(true)
  }

  function openEditExercise(ex: Exercise) {
    setEditExercise(ex)
    setAddSessionId(null)
    setExForm(exerciseToForm(ex))
  }

  function renderExerciseRow(ex: Exercise, session?: DaySession) {
    const expanded = activeExerciseId === ex.id
    return (
      <li key={ex.id} className="rounded-2xl border border-slate-200 bg-white p-3">
        {/* Row 1 — figure + title across the full width (tap: log sets). */}
        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-3 text-right"
          aria-expanded={expanded}
          onClick={() => setActiveExerciseId(expanded ? null : ex.id)}
        >
          <ExerciseMedia exercise={ex} />
          <span className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-text">{ex.name}</span>
        </button>
        {/* Row 2 — chips, full width. */}
        <ExerciseDetails exercise={ex} session={session} />
        {/* Row 3 — actions: swap on the start side, edit / delete on the end. */}
        <div className="mt-2 flex w-full flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1.5">
            {/* Skill-stage rows are owned by the Skill Tree (focus toggle). */}
            {ex.skillStageId ? null : <SwapButton onClick={() => openSwap(ex, session)} />}
          </div>
          <div className="ms-auto flex items-center gap-0.5">
            <IconButton label="עריכת תרגיל" tone="accent" onClick={() => openEditExercise(ex)}>
              <Pencil className="size-3.5" strokeWidth={1.75} />
            </IconButton>
            <IconButton label="מחק תרגיל" tone="danger" onClick={() => deleteExercise(day!.id, ex.id)}>
              <Trash2 className="size-3.5" strokeWidth={1.75} />
            </IconButton>
          </div>
        </div>
        {ex.progression ? (
          <p className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-900" dir="auto">
            <span className="font-bold">התקדמות: </span>
            {ex.progression}
          </p>
        ) : null}
        {/* Row 4 — notes, full width. */}
        <PlanExerciseNotes exercise={ex} />
      </li>
    )
  }

  function renderSession(session: DaySession) {
    const intensity = getSessionIntensityMeta(session)
    return (
      <section
        key={session.id}
        className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 sm:p-4"
      >
        <div className="mb-2 flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-text">{session.name}</p>
            {intensity ? (
              <span
                className={`mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${intensity.className}`}
              >
                {intensity.label}
              </span>
            ) : null}
            <p className="text-xs text-muted">
              {session.exercises.length} תרגילים
            </p>
          </div>
          <IconButton
            label="הוסף תרגיל לאימון"
            tone="accent"
            onClick={() => openAddExercise(session.id)}
          >
            <Plus className="size-3.5" strokeWidth={1.75} />
          </IconButton>
        </div>
        {session.exercises.length === 0 ? (
          <p className="text-sm text-muted">אין תרגילים באימון זה.</p>
        ) : (
          <ul className="space-y-2">
            {session.exercises.map((ex) => renderExerciseRow(ex, session))}
          </ul>
        )}
      </section>
    )
  }

  if (!day) {
    return (
      <>
        <PageHeader title="אימונים" subtitle="אין ימי אימון" />
        <div className="space-y-5 px-4 py-5">
          {tabs}
          <BlockWeekBanner />
          <BlockStatusCard />
          <ActivityLogCard />
          <WeeklyPlanEditor />
        </div>
      </>
    )
  }

  const dayTag = (d: WorkoutDay) =>
    d.id === plan.day?.id ? (plan.source === 'done' ? 'בוצע היום' : 'היום') : d.id === plan.next?.id ? 'הבא בתור' : ''
  const dayTitle = [day.isRest ? day.title : dayPlanLabel(day), dayTag(day)].filter(Boolean).join(' · ')
  const daySummary = day.isRest
    ? 'יום מנוחה'
    : `${lineup.length} תרגילים · ${day.title} ברצף`

  return (
    <>
      <PageHeader
        title="אימונים"
        action={
          <IconButton
            label="עריכת יום"
            tone="accent"
            onClick={() => {
              setDayFocus(day.focus)
              setEditDayOpen(true)
            }}
          >
            <Pencil className="size-4" strokeWidth={1.75} />
          </IconButton>
        }
      />

      <div className="space-y-5 px-4 py-5">
        {tabs}
        <BlockWeekBanner />
        <TodayWorkoutCard />
        <button
          type="button"
          onClick={() => setLibraryOpen(true)}
          className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-right shadow-sm shadow-slate-200/70 transition hover:border-indigo-200 active:scale-[0.99]"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Library className="size-4.5" strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-slate-900">מאגר תרגילים</span>
            <span className="block truncate text-[11px] text-muted">איורים, מנוחה ושריר · הוספת תרגיל משלך</span>
          </span>
          <ChevronLeft className="size-4 shrink-0 text-slate-400" strokeWidth={2} />
        </button>
        <WorkoutLibrary
          currentDayId={day.id}
          currentDayExercises={allExercises}
          expandSignal={librarySignal}
        />

        <section aria-label="רצף האימונים" className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {sequence.map((d, i) => {
            const selected = d.id === day.id
            const tag = dayTag(d)
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setDayId(d.id)
                  setActiveExerciseId(null)
                }}
                aria-pressed={selected}
                className={[
                  'flex min-h-[5rem] min-w-[4.75rem] flex-1 flex-col items-center justify-start gap-1 rounded-2xl px-1.5 py-2.5 text-center transition',
                  selected
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                    : d.isRest
                      ? 'border border-slate-200 bg-slate-50 text-muted'
                      : 'border border-slate-200 bg-white text-text backdrop-blur-md',
                  tag && !selected ? 'ring-1 ring-blue-400' : '',
                ].join(' ')}
              >
                <span className="text-sm font-bold tabular-nums">{i + 1}</span>
                {tag ? (
                  <span
                    className={[
                      'text-[10px] font-semibold',
                      selected ? 'text-white/80' : 'text-blue-600',
                    ].join(' ')}
                  >
                    {tag}
                  </span>
                ) : null}
                <span
                  className={[
                    'line-clamp-2 text-[10px] leading-tight',
                    selected ? 'text-white/80' : 'text-muted',
                  ].join(' ')}
                >
                  {dayPlanLabel(d)}
                </span>
              </button>
            )
          })}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-200/80">
          <div className="flex items-center gap-1 border-b border-slate-200 px-3 py-2">
            <button
              type="button"
              className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-2 py-2 text-right"
              onClick={() => setDayDetailsOpen((v) => !v)}
              aria-expanded={dayDetailsOpen}
            >
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base font-semibold tracking-tight text-slate-900">
                  {dayTitle}
                </h2>
                <p className="mt-0.5 truncate text-xs text-muted">{daySummary}</p>
              </div>
              <ChevronDown
                className={`size-5 shrink-0 text-muted transition-transform duration-200 ${
                  dayDetailsOpen ? 'rotate-180' : ''
                }`}
                strokeWidth={1.75}
              />
            </button>
            <div className="flex shrink-0 items-center gap-0.5 pe-1">
              <DayActionsMenu
                isRest={!!day.isRest}
                onReplace={() => {
                  setLibrarySignal((n) => n + 1)
                  window.requestAnimationFrame(() => {
                    document
                      .getElementById('workout-library')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  })
                }}
                onRest={() => setDayPlan(day.id, { type: 'rest' })}
                onReset={
                  activeProgram && officialBlockForProgram(activeProgram.id)
                    ? () => resetDayToOfficialPlan(day.id)
                    : undefined
                }
              />
            </div>
          </div>

          {/* The next workout starts from the card on top. */}
          {day.isRest || (plan.source !== 'done' && day.id === plan.day?.id) ? null : (
            <div className="flex flex-wrap gap-2 border-b border-slate-200 px-4 py-3">
              <StartWorkoutButton day={day} className="flex-1" />
              <StartWorkoutButton day={day} minimal />
            </div>
          )}

          {day.sessions.length > 1 ? (
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 px-4 py-2">
              {day.sessions.map((session) => (
                <span
                  key={session.id}
                  className="inline-flex max-w-full items-center gap-0.5 rounded-full border border-slate-200 bg-slate-50 py-0.5 ps-2.5 pe-0.5 text-[11px] font-medium text-text"
                >
                  <span className="truncate">{session.name}</span>
                  <button
                    type="button"
                    aria-label={`הסר ${session.name}`}
                    title="הסר אימון"
                    className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-slate-200 hover:text-text"
                    onClick={() => removeDaySession(day.id, session.id)}
                  >
                    <X className="size-3" strokeWidth={2.25} />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          <div
            className={[
              'grid transition-[grid-template-rows] duration-200 ease-out',
              dayDetailsOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
            ].join(' ')}
          >
            <div className="overflow-hidden">
              <div className="space-y-3 p-3 sm:p-5">
                {day.isRest ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-sm text-muted">
                    המקום הזה מוגדר כמנוחה ולא נכלל ברצף.
                  </p>
                ) : (
                  <>
                    <button
                      type="button"
                      className="min-h-11 text-sm text-muted hover:text-text"
                      onClick={() => {
                        setDayFocus(day.focus)
                        setEditDayOpen(true)
                      }}
                    >
                      {day.focus || 'הוסף מיקוד ליום…'}
                    </button>

                    <Button variant="surface" onClick={() => openAddExercise(null)}>
                      <Plus className="size-3.5" strokeWidth={1.75} />
                      תרגיל
                    </Button>

                    <div className="space-y-3">
                      {skillItems.length ? (
                        <section className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
                          <p className="text-sm font-extrabold text-indigo-900">
                            🎯 עץ מיומנויות · מעקב מקושר
                          </p>
                          <p className="text-[11px] text-indigo-800/80">
                            השלב שבפוקוס נמדד מהתרגיל שכבר קיים בתוכנית / בשגרת הבוקר — בלי עותק נוסף (1 נכנס, 1 יוצא)
                          </p>
                          <ul className="mt-2 space-y-1.5">
                            {skillItems.map((item) => (
                              <li
                                key={item.nodeId}
                                className="rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-indigo-100"
                              >
                                <p className="font-bold text-text" dir="auto">
                                  {item.exercise.name}{' '}
                                  <span className="font-semibold text-muted tabular-nums">
                                    {item.exercise.sets} × {item.exercise.reps}
                                  </span>
                                </p>
                                <p className="mt-0.5 text-[11px] text-indigo-700" dir="auto">
                                  {item.branchTitle} · שלב {item.order} מתוך {item.tierCount}
                                </p>
                                {(() => {
                                  const src = skillItemSource(item, activeProgram?.days ?? [], morningRoutine)
                                  return (
                                    <p
                                      className={`mt-0.5 text-[11px] font-semibold ${src.linked ? 'text-emerald-700' : 'text-amber-700'}`}
                                      dir="auto"
                                    >
                                      {src.linked ? '🔗 נמדד מ: ' : '⚠️ '}
                                      {src.label}
                                    </p>
                                  )
                                })()}
                              </li>
                            ))}
                          </ul>
                        </section>
                      ) : null}
                      {day.sessions.map(renderSession)}

                      {(day.exercises.length > 0 || day.sessions.length === 0) && (
                        <section className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-2.5 sm:p-4">
                          <div className="mb-2 flex items-center justify-between">
                            <p className="text-sm font-semibold text-text">
                              תרגילים עצמאיים
                            </p>
                            <IconButton
                              label="הוסף תרגיל"
                              tone="accent"
                              onClick={() => openAddExercise(null)}
                            >
                              <Plus className="size-3.5" strokeWidth={1.75} />
                            </IconButton>
                          </div>
                          {day.exercises.length === 0 ? (
                            <p className="text-sm text-muted">
                              אין תרגילים עצמאיים. בחר אימון מהספרייה או הוסף תרגיל בודד.
                            </p>
                          ) : (
                            <ul className="space-y-2">
                              {day.exercises.map((ex) => renderExerciseRow(ex))}
                            </ul>
                          )}
                        </section>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {activeExercise && !day.isRest && dayDetailsOpen ? (
          <SetLogger
            exercise={activeExercise}
            dayId={day.id}
            onLog={addQuickSet}
          />
        ) : null}

        <WorkoutHistoryCard collapseAfter={3} />
        <div id="block">
          <BlockStatusCard />
        </div>
        <ActivityLogCard />
        <WeeklyPlanEditor />
      </div>

      <ExerciseLibrarySheet open={libraryOpen} onClose={() => setLibraryOpen(false)} onToast={flash.show} />
      <ExerciseSwapSheet
        open={swapTarget != null}
        onClose={() => setSwapTarget(null)}
        oldName={swapTarget?.name ?? ''}
        existingNames={swapTarget?.siblings ?? []}
        onPick={pickSwap}
      />
      {flash.node}

      <Modal
        open={editDayOpen}
        title="עריכת יום אימון"
        onClose={() => setEditDayOpen(false)}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            updateWorkoutDay(day.id, { focus: dayFocus.trim() })
            setEditDayOpen(false)
          }}
        >
          <label className="block text-xs text-muted">
            מיקוד
            <input
              value={dayFocus}
              onChange={(e) => setDayFocus(e.target.value)}
              className="mt-1 field"
            />
          </label>
          <Button type="submit" className="w-full" variant="accent">
            שמור
          </Button>
        </form>
      </Modal>

      <Modal
        open={addOpen || !!editExercise}
        title={editExercise ? 'עריכת תרגיל' : 'הוספת תרגיל'}
        onClose={() => {
          setAddOpen(false)
          setEditExercise(null)
          setAddSessionId(null)
        }}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            const payload = formToExercise(exForm)
            if (!payload.name) return
            if (editExercise) {
              updateExercise(day.id, editExercise.id, payload)
            } else {
              addExercise(day.id, payload, addSessionId)
            }
            setAddOpen(false)
            setEditExercise(null)
            setAddSessionId(null)
          }}
        >
          <ExerciseFormFields form={exForm} setForm={setExForm} originalName={editExercise?.name} />
          <Button type="submit" className="w-full" variant="accent">
            שמור תרגיל
          </Button>
        </form>
      </Modal>
    </>
  )
}
