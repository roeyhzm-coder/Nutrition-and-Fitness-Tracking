/**
 * Rest-day focus sessions: short, editable practices the user can switch on and off.
 * A session may be linked to a skill-tree track; only its own switch makes it active.
 * They ride in the synced coach state. Completions are separate entries (one per
 * session and day), so ticking a day on one device never collides with editing
 * the exercises on another, and nothing here counts as a strength workout.
 */

import { shiftDateKey } from './aiCheckin'
import { workoutPerformedOn } from './caloriesBurned'
import { FOCUS_SEED_AT, type StoredFocusSession } from '../data/focusSessionSeed'
import type { CoachState } from './coach'
import { liveBranches, type SkillTreeState } from './skillTree'
import { localDateKey, parseLocalDateKey, uid, type WorkoutLog, type WorkoutTemplate } from './types'
import { startOfCalendarWeek, weekDates, type WeekStartDay } from './weeklyConsistency'

export type FocusCompletion = { done: boolean; updatedAt: string }

export type RestDayFocusSession = Omit<StoredFocusSession, 'deleted'> & { completedDates: string[] }

export const FOCUS_COUNT_DAYS = 14

/** Library templates of the former mini-sessions: an edit made there carries over. */
const FORMER_MINI: Readonly<Record<string, { templateId: string; workoutName: string }>> = {
  'focus-handstand': { templateId: 'tpl-b3-mini-handstand', workoutName: 'מיני-סשן: עמידת ידיים' },
  'focus-splits': { templateId: 'tpl-b3-mini-split', workoutName: 'מיני-סשן: שפגאט רחב' },
}

const WEEKDAY_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'] as const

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

/** Sessions switched on: what rest days are for right now. */
export function activeFocusSessions(sessions: RestDayFocusSession[]): RestDayFocusSession[] {
  return sessions.filter((s) => s.enabled)
}

/** "עמידת ידיים + שפגאט רחב", or null when everything is off. */
export function activeFocusLabel(sessions: RestDayFocusSession[]): string | null {
  return activeFocusSessions(sessions).map((s) => s.title).join(' + ') || null
}

export type FocusWeekDay = { date: string; weekday: string; done: RestDayFocusSession[] }

/** The running week: which days had a focus session. Two sessions on one day are one day. */
export function focusWeek(
  sessions: RestDayFocusSession[],
  weekStartsOn: WeekStartDay,
  today = localDateKey(),
): { days: FocusWeekDay[]; count: number } {
  const days = weekDates(startOfCalendarWeek(parseLocalDateKey(today), weekStartsOn)).map((date) => ({
    date,
    weekday: WEEKDAY_SHORT[parseLocalDateKey(date).getDay()]!,
    done: sessions.filter((s) => s.completedDates.includes(date)),
  }))
  return { days, count: days.filter((d) => d.done.length).length }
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

export function setFocusTarget(state: CoachState, perWeek: number): CoachState {
  return { ...state, focusTarget: { perWeek, updatedAt: new Date().toISOString() } }
}

export function setFocusDone(state: CoachState, id: string, date: string, done: boolean): CoachState {
  return {
    ...state,
    focusDone: { ...state.focusDone, [completionKey(id, date)]: { done, updatedAt: new Date().toISOString() } },
  }
}

export function formatFocusSessionsSection(
  sessions: RestDayFocusSession[],
  tree: SkillTreeState,
  week: { target: number; weekStartsOn: WeekStartDay },
  today = localDateKey(),
): string {
  const { count } = focusWeek(sessions, week.weekStartsOn, today)
  const tracks = liveBranches(tree)
  const lines = [
    '## אימוני פוקוס לימי מנוחה',
    `- יעד: ${week.target} בשבוע · השבוע: ${count}/${week.target}${count >= week.target ? ' (עמד ביעד)' : ''}`,
    `- פוקוס פעיל כרגע: ${activeFocusLabel(sessions) ?? 'אין'}`,
    '- אינם נספרים ביעד האימונים השבועי ואינם מזיזים את רצף האימונים.',
  ]
  for (const s of [...sessions].sort((a, b) => Number(b.enabled) - Number(a.enabled))) {
    const track = tracks.find((b) => b.id === s.skillTrackId)
    lines.push(
      `### ${s.title}${track ? ` (מסלול: ${track.title})` : ''} · ${s.enabled ? 'פעיל' : 'כבוי'} · בוצע ${completionsInLastDays(s, today)} פעמים ב-${FOCUS_COUNT_DAYS} הימים האחרונים`,
      ...s.exercises.map(
        (e, i) => `${i + 1}. ${e.name} — ${e.sets} × ${e.repsOrDuration}${e.notes.trim() ? ` · ${e.notes.trim()}` : ''}`,
      ),
    )
  }
  if (!sessions.length) lines.push('- אין אימוני פוקוס מוגדרים.')
  return lines.join('\n')
}
