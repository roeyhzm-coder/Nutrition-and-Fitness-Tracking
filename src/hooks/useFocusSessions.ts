import { useMemo } from 'react'
import { useAppData } from '../context/AppDataContext'
import { useWorkoutSession } from '../context/WorkoutSessionContext'
import {
  activeFocusSessions,
  removeFocusSession,
  restDayFocusSessions,
  setFocusDone,
  setFocusTarget,
  withFocusSession,
  type RestDayFocusSession,
} from '../lib/focusSessions'
import { liveBranches } from '../lib/skillTree'
import { useTodayKey } from './useTodayKey'

/** Rest-day focus sessions and their actions, shared by the dashboard, the workouts and the skill-tree screens. */
export function useFocusSessions() {
  const { coach, updateCoach, workoutTemplates, skillTree } = useAppData()
  const { workoutLogs } = useWorkoutSession()
  const today = useTodayKey()
  const sessions = useMemo(
    () => restDayFocusSessions(coach, { templates: workoutTemplates, logs: workoutLogs }),
    [coach, workoutTemplates, workoutLogs],
  )
  return {
    today,
    sessions,
    /** Only the sessions switched on. */
    active: useMemo(() => activeFocusSessions(sessions), [sessions]),
    /** Every skill-tree track a session can be linked to. */
    tracks: useMemo(() => liveBranches(skillTree), [skillTree]),
    target: coach.focusTarget.perWeek,
    setTarget: (perWeek: number) => updateCoach((prev) => setFocusTarget(prev, perWeek)),
    save: (session: RestDayFocusSession) => updateCoach((prev) => withFocusSession(prev, session)),
    remove: (id: string) => updateCoach((prev) => removeFocusSession(prev, id)),
    setEnabled: (session: RestDayFocusSession, enabled: boolean) =>
      updateCoach((prev) => withFocusSession(prev, { ...session, enabled })),
    toggleDay: (session: RestDayFocusSession, date: string) =>
      updateCoach((prev) => setFocusDone(prev, session.id, date, !session.completedDates.includes(date))),
  }
}
