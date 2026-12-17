/**
 * Rest-day focus sessions: one short, editable practice per skill-tree track.
 * They ride in the synced coach state. Completions are separate entries (one per
 * session and day), so ticking a day on one device never collides with editing
 * the exercises on another, and nothing here counts as a strength workout.
 */

import { shiftDateKey } from './aiCheckin'
import { workoutPerformedOn } from './caloriesBurned'
import { FOCUS_SEED_AT, type StoredFocusSession } from '../data/focusSessionSeed'
import type { CoachState } from './coach'
import { liveBranches, type SkillTreeState } from './skillTree'
import { localDateKey, uid, type WorkoutLog, type WorkoutTemplate } from './types'

export type FocusCompletion = { done: boolean; updatedAt: string }

export type RestDayFocusSession = Omit<StoredFocusSession, 'deleted'> & { completedDates: string[] }

export const FOCUS_COUNT_DAYS = 14

/** Library templates of the former mini-sessions: an edit made there carries over. */
const FORMER_MINI: Readonly<Record<string, { templateId: string; workoutName: string }>> = {
  'focus-handstand': { templateId: 'tpl-b3-mini-handstand', workoutName: 'מיני-סשן: עמידת ידיים' },
  'focus-splits': { templateId: 'tpl-b3-mini-split', workoutName: 'מיני-סשן: שפגאט רחב' },
}

const completionKey = (sessionId: string, date: string) => `${sessionId}|${date}`

/** Sessions with their completed days. Former mini-session workouts count as completed days. */
export function restDayFocusSessions(
  state: Pick<CoachState, 'focusSessions' | 'focusDone'>,
  ctx: { templates?: WorkoutTemplate[]; logs?: WorkoutLog[] } = {},
): RestDayFocusSession[] {
  return Object.values(state.focusSessions)
    .filter((s) => !s.deleted)
    .map((s) => {
      const { deleted: _deleted, ...session } = s
      const template =
        s.updatedAt === FOCUS_SEED_AT ? ctx.templates?.find((t) => t.id === FORMER_MINI[s.id]?.templateId && t.exercises.length) : undefined
      const dates = new Set(
        (ctx.logs ?? [])
          .filter((l) => l.workoutName.trim() === FORMER_MINI[s.id]?.workoutName)
          .map(workoutPerformedOn),
      )
      for (const [key, entry] of Object.entries(state.focusDone)) {
        if (!key.startsWith(`${s.id}|`)) continue
        const date = key.slice(s.id.length + 1)
        if (entry.done) dates.add(date)
        else dates.delete(date)
      }
      return {
        ...session,
        exercises: template
          ? template.exercises.map((ex, i) => ({
              id: `${s.id}-${i + 1}`,
              name: ex.name,
              sets: ex.sets,
              repsOrDuration: ex.reps,
              notes: ex.notes ?? '',
            }))
          : s.exercises,
        completedDates: [...dates].sort(),
      }
    })
    .sort((a, b) => a.title.localeCompare(b.title, 'he'))
}

/** Sessions of the tracks in focus first; the rest wait until their track is back in focus. */
export function splitByFocus(sessions: RestDayFocusSession[], tree: SkillTreeState) {
  const inFocus = new Set(focusTracks(tree).map((b) => b.id))
  return {
    active: sessions.filter((s) => inFocus.has(s.skillTrackId)),
    waiting: sessions.filter((s) => !inFocus.has(s.skillTrackId)),
  }
}

/** Skill-tree tracks in active focus. */
export function focusTracks(tree: SkillTreeState) {
  return liveBranches(tree).filter((b) => b.status === 'active_focus')
}

export function completionsInLastDays(session: RestDayFocusSession, today = localDateKey(), days = FOCUS_COUNT_DAYS): number {
  const from = shiftDateKey(today, 1 - days)
  return session.completedDates.filter((d) => d >= from && d <= today).length
}

export function newFocusSession(skillTrackId: string, title: string): RestDayFocusSession {
  return { id: `focus-${uid()}`, skillTrackId, title, enabled: true, exercises: [], completedDates: [], updatedAt: FOCUS_SEED_AT }
}

export function withFocusSession(state: CoachState, session: RestDayFocusSession): CoachState {
  const { completedDates: _dates, ...stored } = session
  return {
    ...state,
    focusSessions: { ...state.focusSessions, [session.id]: { ...stored, updatedAt: new Date().toISOString() } },
  }
}

export function removeFocusSession(state: CoachState, id: string): CoachState {
  const session = state.focusSessions[id]
  if (!session) return state
  return {
    ...state,
    focusSessions: { ...state.focusSessions, [id]: { ...session, deleted: true, updatedAt: new Date().toISOString() } },
  }
}

export function setFocusDone(state: CoachState, id: string, date: string, done: boolean): CoachState {
  return {
    ...state,
    focusDone: { ...state.focusDone, [completionKey(id, date)]: { done, updatedAt: new Date().toISOString() } },
  }
}

export function formatFocusSessionsSection(sessions: RestDayFocusSession[], tree: SkillTreeState, today = localDateKey()): string {
  const { active } = splitByFocus(sessions, tree)
  const tracks = focusTracks(tree)
  const lines = [
    '## אימוני פוקוס לימי מנוחה',
    '- מקושרים למסלולים שבפוקוס בעץ המיומנויות. אינם נספרים ביעד האימונים השבועי ואינם מזיזים את רצף האימונים.',
  ]
  for (const s of active) {
    const track = tracks.find((b) => b.id === s.skillTrackId)
    lines.push(
      `### ${s.title} (מסלול: ${track?.title ?? s.title}) · ${s.enabled ? 'פעיל' : 'כבוי'} · בוצע ${completionsInLastDays(s, today)} פעמים ב-${FOCUS_COUNT_DAYS} הימים האחרונים`,
      ...s.exercises.map(
        (e, i) => `${i + 1}. ${e.name} — ${e.sets} × ${e.repsOrDuration}${e.notes.trim() ? ` · ${e.notes.trim()}` : ''}`,
      ),
    )
  }
  if (!active.length) lines.push('- אין אימון פוקוס למסלולים שבפוקוס כרגע.')
  return lines.join('\n')
}
