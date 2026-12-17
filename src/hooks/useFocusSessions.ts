import { useMemo } from 'react'
import { useAppData } from '../context/AppDataContext'
import { useWorkoutSession } from '../context/WorkoutSessionContext'
import {
  focusTracks,
  removeFocusSession,
  restDayFocusSessions,
  setFocusDone,
  splitByFocus,
  withFocusSession,
  type RestDayFocusSession,
} from '../lib/focusSessions'
import { useTodayKey } from './useTodayKey'

/** Rest-day focus sessions and their actions, shared by the workouts and the skill-tree screens. */
export function useFocusSessions() {
  const { coach, updateCoach, workoutTemplates, skillTree } = useAppData()
  const { workoutLogs } = useWorkoutSession()
  const today = useTodayKey()
  const sessions = useMemo(
    () => restDayFocusSessions(coach, { templates: workoutTemplates, logs: workoutLogs }),
    [coach, workoutTemplates, workoutLogs],
  )
  const { active, waiting } = useMemo(() => splitByFocus(sessions, skillTree), [sessions, skillTree])
  return {
    today,
    sessions,
    active,
    waiting,
    tracks: useMemo(() => focusTracks(skillTree), [skillTree]),
    save: (session: RestDayFocusSession) => updateCoach((prev) => withFocusSession(prev, session)),
    remove: (id: string) => updateCoach((prev) => removeFocusSession(prev, id)),
    setEnabled: (session: RestDayFocusSession, enabled: boolean) =>
      updateCoach((prev) => withFocusSession(prev, { ...session, enabled })),
    toggleToday: (session: RestDayFocusSession) =>
      updateCoach((prev) => setFocusDone(prev, session.id, today, !session.completedDates.includes(today))),
  }
}
