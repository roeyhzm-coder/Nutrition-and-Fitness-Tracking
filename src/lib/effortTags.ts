/**
 * Ultra-light intensity tags for Block 3 sessions / exercises.
 * Explicit `effortTag` / `sessionIntensity` win; otherwise infer from names.
 */

import type {
  DaySession,
  EffortTag,
  Exercise,
  SessionIntensity,
  WorkoutTemplate,
} from './types'

export type EffortMeta = {
  tag: EffortTag
  label: string
  /** Tailwind chip classes (bg + text). */
  className: string
}

export type SessionIntensityMeta = {
  intensity: SessionIntensity
  label: string
  className: string
}

const PEAK: EffortMeta = {
  tag: 'peak_strength',
  label: 'כוח שיא',
  className: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80',
}

const EXPLOSIVE: EffortMeta = {
  tag: 'explosive',
  label: 'מתפרץ · מהירות',
  className: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200/80',
}

const VOLUME: EffortMeta = {
  tag: 'controlled_volume',
  label: 'נפח · RIR 1-2',
  className: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80',
}

const SESSION_HEAVY: SessionIntensityMeta = {
  intensity: 'heavy',
  label: 'כוח שיא',
  className: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200/70',
}

const SESSION_CONTROLLED: SessionIntensityMeta = {
  intensity: 'controlled',
  label: 'עצימות מבוקרת · מתפרץ + נפח',
  className: 'bg-teal-50 text-teal-800 ring-1 ring-teal-200/70',
}

export const EFFORT_EXPORT_LABEL: Record<EffortTag, string> = {
  peak_strength: 'כוח שיא — משקל מקסימלי',
  explosive: 'מתפרץ — 100% מהירות וגובה, משקל קל',
  controlled_volume: 'נפח מבוקר — טווח מלא, RIR 1-2',
}

export function resolveSessionIntensity(
  session: Pick<DaySession, 'name' | 'sessionIntensity' | 'sourceTemplateId'> | null | undefined,
  template?: Pick<WorkoutTemplate, 'sessionIntensity' | 'name'> | null,
): SessionIntensity | null {
  if (session?.sessionIntensity) return session.sessionIntensity
  if (template?.sessionIntensity) return template.sessionIntensity
  const name = `${session?.name ?? ''} ${template?.name ?? ''}`
  if (/משולב|combo/i.test(name)) return 'controlled'
  if (/משיכה|דחיפה|pull|push/i.test(name)) return 'heavy'
  return null
}

export function getSessionIntensityMeta(
  session: Pick<DaySession, 'name' | 'sessionIntensity' | 'sourceTemplateId'> | null | undefined,
  template?: Pick<WorkoutTemplate, 'sessionIntensity' | 'name'> | null,
): SessionIntensityMeta | null {
  const intensity = resolveSessionIntensity(session, template)
  if (intensity === 'heavy') return SESSION_HEAVY
  if (intensity === 'controlled') return SESSION_CONTROLLED
  return null
}

/** Infer effort from exercise + session role when `effortTag` is unset. */
export function inferEffortTag(
  exercise: Pick<Exercise, 'name' | 'effortTag' | 'skillStageId'>,
  sessionIntensity: SessionIntensity | null,
): EffortTag | null {
  if (exercise.effortTag) return exercise.effortTag
  const name = exercise.name

  // Accessories / isolation / core / hangs — zero clutter.
  if (
    /curl|כפיפ|zottman|rdl|דדליפט|lateral|הרחק|wipers?|וישרים|תלייה|תליה|hang(?!\s*ing\s*wind)|skull|פשיטת/i.test(
      name,
    )
  ) {
    return null
  }

  if (/מתפרץ|explosive|high\s*pull|chest\s*to\s*bar|ניתוק/i.test(name)) {
    return 'explosive'
  }

  if (
    /נפח מבוקר|controlled\s*volume|ניטרלית או רחבה \(נפח|חתירה ביד אחת|(single|one)[-\s]*arm\s*(dumbbell\s*)?row/i.test(
      name,
    )
  ) {
    return 'controlled_volume'
  }

  if (sessionIntensity === 'controlled') {
    if (/מתח|pull|מקבילים|dip|כתפיים|shoulder|skull|הרחק/i.test(name)) {
      return /מתפרץ|explosive|high\s*pull|chest\s*to\s*bar/i.test(name)
        ? 'explosive'
        : 'controlled_volume'
    }
    return 'controlled_volume'
  }

  if (sessionIntensity === 'heavy') {
    // Primary heavy compounds + skill slot work.
    if (
      exercise.skillStageId ||
      /^מתח בנים$|סופינציה עם משקל|weighted\s*chin|archer|קשת|מקבילים כבד|dip|bulgarian|בולגרי|pike|hspu|handstand|wall\s*hspu|pseudo\s*planche|פסאודו|planche/i.test(
        name,
      )
    ) {
      return 'peak_strength'
    }
  }

  return null
}

export function getExerciseEffortMeta(
  exercise: Pick<Exercise, 'name' | 'effortTag' | 'skillStageId'>,
  session:
    | Pick<DaySession, 'name' | 'sessionIntensity' | 'sourceTemplateId'>
    | { sessionIntensity?: SessionIntensity; name?: string }
    | null
    | undefined,
): EffortMeta | null {
  const intensity =
    session && 'sessionIntensity' in session
      ? resolveSessionIntensity(session as DaySession)
      : null
  const tag = inferEffortTag(exercise, intensity)
  if (tag === 'peak_strength') return PEAK
  if (tag === 'explosive') return EXPLOSIVE
  if (tag === 'controlled_volume') return VOLUME
  return null
}

/** Resolve intensity from a free-text workout name (active tracker / history). */
export function intensityFromWorkoutName(name: string): SessionIntensity | null {
  if (/משולב|combo/i.test(name)) return 'controlled'
  if (/משיכה|דחיפה|pull|push/i.test(name)) return 'heavy'
  return null
}
