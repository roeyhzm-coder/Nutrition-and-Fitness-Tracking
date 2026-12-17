import { useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, ChevronDown, Pencil } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { withStoredDefaults } from '../../lib/exerciseDefaultsStore'
import { programBlockNumber } from '../../lib/blocks'
import { groupTemplates } from '../../lib/workoutLibrary'
import type { Exercise, WorkoutTemplate } from '../../lib/types'
import { Button } from '../ui/button'
import { IconButton } from '../ui/IconButton'
import { ExerciseSummary } from './ExerciseSummary'
import { TemplateEditor } from './TemplateEditor'

type WorkoutLibraryProps = {
  currentDayId: string
  currentDayExercises: Exercise[]
  expandSignal?: number
}

export function WorkoutLibrary({
  currentDayId,
  currentDayExercises,
  expandSignal = 0,
}: WorkoutLibraryProps) {
  const {
    workoutDays,
    workoutTemplates,
    addWorkoutTemplate,
    updateWorkoutTemplate,
    deleteWorkoutTemplate,
    assignTemplateToDay,
    saveDayAsTemplate,
    activeProgram,
    workoutPrograms,
    exerciseDefaults,
  } = useAppData()

  const [expanded, setExpanded] = useState(false)
  const [highlight, setHighlight] = useState(false)
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const [openTemplateId, setOpenTemplateId] = useState<string | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [activeTemplate, setActiveTemplate] = useState<WorkoutTemplate | null>(
    null,
  )
  const [toast, setToast] = useState<string | null>(null)

  const activeBlock = activeProgram ? programBlockNumber(activeProgram) : null
  const groups = useMemo(() => groupTemplates(workoutTemplates, activeBlock), [workoutTemplates, activeBlock])
  const total = groups.reduce((n, g) => n + g.templates.length, 0)
  /** Saved weights of a block live under its program. */
  const blockIdOf = (block: number | null) =>
    block == null ? null : (workoutPrograms.find((p) => programBlockNumber(p) === block)?.id ?? null)

  const currentDay = workoutDays.find((d) => d.id === currentDayId)

  useEffect(() => {
    if (!expandSignal) return
    setExpanded(true)
    setOpenGroup((prev) => prev ?? `block-${activeBlock}`)
    setHighlight(true)
    const handle = window.setTimeout(() => setHighlight(false), 1800)
    return () => window.clearTimeout(handle)
    // Runs once per request, with the block that is active then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandSignal])

  function openCreate() {
    setCreating(true)
    setActiveTemplate(null)
    setEditorOpen(true)
  }

  function openEdit(t: WorkoutTemplate) {
    setCreating(false)
    setActiveTemplate(t)
    setEditorOpen(true)
  }

  function replaceOnCurrentDay(t: WorkoutTemplate) {
    assignTemplateToDay(currentDayId, t.id)
    const dayLabel = currentDay?.title ?? ''
    setToast(`הוחלף ל«${t.name}» ביום ${dayLabel}`)
    window.setTimeout(() => setToast(null), 2200)
  }

  function templateRow(t: WorkoutTemplate, block: number | null) {
    const open = openTemplateId === t.id
    const blockId = blockIdOf(block)
    return (
      <li key={t.id} className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpenTemplateId(open ? null : t.id)}
            className="flex min-h-14 min-w-0 flex-1 items-center gap-2 px-3 py-2 text-right"
          >
            <ChevronDown
              className={`size-4 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
              strokeWidth={2}
            />
            <span className="min-w-0">
              <span className="block text-sm font-bold text-text">{t.name}</span>
              <span className="block text-xs text-muted">{t.exercises.length} תרגילים</span>
            </span>
          </button>
          <IconButton label={`ערוך ${t.name}`} tone="accent" className="me-1" onClick={() => openEdit(t)}>
            <Pencil className="size-4" strokeWidth={1.75} />
          </IconButton>
        </div>
        {open ? (
          <div className="space-y-2 border-t border-slate-200 p-3">
            {t.exercises.length ? (
              <ul className="space-y-3">
                {t.exercises.map((ex) => (
                  <li key={ex.id}>
                    <ExerciseSummary exercise={withStoredDefaults(ex, exerciseDefaults, blockId)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">אין תרגילים באימון זה.</p>
            )}
            {currentDay && t.exercises.length ? (
              <Button
                variant="surface"
                className="w-full"
                onClick={() => {
                  if (window.confirm(`להחליף את האימון ב"${currentDay.title}" ב"${t.name}"?`)) replaceOnCurrentDay(t)
                }}
              >
                <ArrowLeftRight className="size-3.5" strokeWidth={2} />
                החלף את {currentDay.title} באימון הזה
              </Button>
            ) : null}
          </div>
        ) : null}
      </li>
    )
  }

  return (
    <>
      <section
        id="workout-library"
        className={[
          'rounded-2xl border bg-white shadow-sm shadow-slate-200/80 transition',
          highlight
            ? 'border-blue-400 ring-2 ring-blue-500/30'
            : 'border-slate-200',
        ].join(' ')}
      >
        <button
          type="button"
          className="flex w-full min-h-14 items-center justify-between gap-3 px-5 py-4 text-right"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-base font-semibold tracking-tight text-slate-900">
              ספריית אימונים
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {total} אימונים לפי בלוקים
              {!expanded ? ' · לחץ לפתיחה' : ''}
            </p>
          </div>
          <ChevronDown
            className={`size-5 shrink-0 text-muted transition-transform duration-200 ${
              expanded ? 'rotate-180' : ''
            }`}
            strokeWidth={1.75}
          />
        </button>

        <div
          className={[
            'grid transition-[grid-template-rows] duration-200 ease-out',
            expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
          ].join(' ')}
        >
          <div className="overflow-hidden">
            <div className="space-y-3 border-t border-slate-200 p-5">
              <p className="text-xs text-muted">
                לחיצה על בלוק פותחת את האימונים שלו, ולחיצה על אימון את התרגילים.
              </p>
              {toast ? (
                <p
                  role="status"
                  className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800"
                >
                  {toast}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="surface"
                  onClick={() => {
                    saveDayAsTemplate(
                      currentDayId,
                      `תבנית · ${new Date().toLocaleDateString('he-IL')}`,
                    )
                  }}
                >
                  שמור יום נוכחי כתבנית
                </Button>
                <Button variant="accent" onClick={openCreate}>
                  תבנית חדשה
                </Button>
              </div>
              <ul className="space-y-2">
                {groups.map((g) => {
                  const open = openGroup === g.id
                  return (
                    <li key={g.id} className="rounded-2xl bg-slate-100">
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpenGroup(open ? null : g.id)}
                        className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-right"
                      >
                        <span className="text-sm font-bold text-text">{g.label}</span>
                        <span className="flex items-center gap-1.5 text-xs tabular-nums text-muted">
                          {g.templates.length}
                          <ChevronDown
                            className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`}
                            strokeWidth={2}
                          />
                        </span>
                      </button>
                      {open ? (
                        <div className="px-2 pb-2">
                          {g.templates.length ? (
                            <ul className="space-y-2">{g.templates.map((t) => templateRow(t, g.block))}</ul>
                          ) : (
                            <p className="px-1 pb-1 text-xs text-muted">
                              {g.block == null ? 'אין אימונים מותאמים עדיין.' : 'האימונים של הבלוק הזה נמצאים ברצף למעלה.'}
                            </p>
                          )}
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <TemplateEditor
        open={editorOpen}
        template={activeTemplate}
        isCreating={creating && !activeTemplate}
        seedExercises={creating && !activeTemplate ? currentDayExercises : []}
        workoutDays={workoutDays}
        onClose={() => {
          setEditorOpen(false)
          setActiveTemplate(null)
          setCreating(false)
        }}
        onSave={({ id, name, exercises, estimatedCalories }) => {
          if (id) {
            updateWorkoutTemplate(id, { name, exercises, estimatedCalories })
            setActiveTemplate((prev) =>
              prev && prev.id === id
                ? {
                    ...prev,
                    name,
                    exercises,
                    estimatedCalories,
                    updatedAt: new Date().toISOString(),
                  }
                : prev,
            )
          } else {
            const newId = addWorkoutTemplate({ name, exercises, estimatedCalories })
            setActiveTemplate({
              id: newId,
              name,
              exercises,
              estimatedCalories,
              updatedAt: new Date().toISOString(),
            })
            setCreating(false)
          }
        }}
        onDelete={deleteWorkoutTemplate}
        onApplyToDay={(templateId, dayId, exercises) => {
          assignTemplateToDay(dayId, templateId, exercises)
        }}
      />
    </>
  )
}
