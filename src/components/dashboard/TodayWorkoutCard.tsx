import { Link } from 'react-router-dom'
import { useAppData } from '../../context/AppDataContext'
import { useWorkoutSession } from '../../context/WorkoutSessionContext'
import { useTrainingSequence } from '../../hooks/useTrainingSequence'
import { caloriesBurnedOnDate, workoutPerformedOn } from '../../lib/caloriesBurned'
import { getSessionIntensityMeta } from '../../lib/effortTags'
import { dayWorkoutName, isMiniSession } from '../../lib/trainingSequence'
import { dayAllExercises, type WorkoutDay } from '../../lib/types'
import { parseDayMark } from '../../lib/weeklyConsistency'
import { Card } from '../ui/Card'
import { LowEnergyRule, MiniSessions, SequenceWarnings, TodayChoice } from '../workouts/SequenceParts'
import { StartWorkoutButton } from '../workouts/WeeklyPlanParts'
import { WorkoutCompletedBadge } from '../workouts/WorkoutCompletedBadge'

function WorkoutSummary({ day, position, total }: { day: WorkoutDay; position: number; total: number }) {
  const meta = getSessionIntensityMeta(day.sessions?.[0])
  return (
    <div>
      <p className="font-display text-lg font-bold text-text">{dayWorkoutName(day)}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
        {meta ? (
          <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.className}`}>{meta.label}</span>
        ) : null}
        {position > 0 ? <span>אימון {position} מתוך {total} ברצף</span> : null}
        <span>{dayAllExercises(day).length} תרגילים</span>
      </div>
    </div>
  )
}

/** Next workout of the sequence, whatever the weekday, with the minimum version and rest-day options. */
export function TodayWorkoutCard() {
  const { consistencyDayMarks, focusTracks } = useAppData()
  const { workoutLogs } = useWorkoutSession()
  const { today, sequence, plan, warnings } = useTrainingSequence()
  const done = plan.source === 'done'
  const rest = plan.type === 'rest'
  const completedName =
    parseDayMark(consistencyDayMarks[today])?.workoutName ||
    workoutLogs
      .filter((l) => workoutPerformedOn(l) === today && !isMiniSession(l.workoutName))
      .map((l) => l.workoutName)
      .join(', ')
  const burned = caloriesBurnedOnDate(today, { workoutLogs, focusTracks })
  const positionOf = (day: WorkoutDay) => sequence.findIndex((d) => d.id === day.id) + 1

  return (
    <Card
      title={done ? 'האימון של היום' : rest ? 'היום מנוחה' : 'האימון הבא'}
      action={
        <Link to="/workouts" className="text-xs font-semibold text-blue-600 hover:underline">
          כל האימונים
        </Link>
      }
    >
      {done ? (
        <div className="space-y-2">
          <WorkoutCompletedBadge />
          {completedName ? <p className="text-center text-xs text-muted">{completedName}</p> : null}
          {burned > 0 ? <p className="text-center text-xs text-orange-700">נשרפו {burned} קק״ל</p> : null}
          {plan.next ? (
            <p className="text-center text-xs text-muted">
              הבא ברצף: <span className="font-semibold text-text">{dayWorkoutName(plan.next)}</span>
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          {plan.day ? (
            <>
              <WorkoutSummary day={plan.day} position={positionOf(plan.day)} total={sequence.length} />
              <SequenceWarnings warnings={warnings} />
              <div className="flex gap-2">
                <StartWorkoutButton day={plan.day} className="flex-1" />
                <StartWorkoutButton day={plan.day} minimal />
              </div>
            </>
          ) : rest ? (
            <>
              {plan.next ? (
                <p className="text-sm text-muted">
                  הבא ברצף: <span className="font-semibold text-text">{dayWorkoutName(plan.next)}</span>
                </p>
              ) : null}
              <MiniSessions />
            </>
          ) : (
            <p className="text-sm text-muted">אין עדיין אימונים בתוכנית הפעילה.</p>
          )}
          <TodayChoice />
          {rest ? null : <LowEnergyRule />}
        </div>
      )}
    </Card>
  )
}
