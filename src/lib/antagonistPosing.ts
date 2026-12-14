/**
 * Antagonist posing ("פוזינג נגדי") — a short isometric squeeze of the muscle
 * opposite to the one an exercise works, cued between sets.
 *
 * Preferences are keyed by canonical exercise name (the same exercise in the
 * plan, a library template and the active workout share one setting) and
 * synced inside the `consistency_day_marks` JSON under
 * ANTAGONIST_PAYLOAD_KEY (no Supabase table / migration), per-entry
 * last-write-wins on `updatedAt`.
 */

import { canonicalExerciseKey } from './exerciseDefaults'

export { ANTAGONIST_PAYLOAD_KEY } from './weeklyConsistency'

export const ANTAGONIST_STORAGE_KEY = 'tn.antagonistPosing.v1'
export const ANTAGONIST_LABEL = 'פוזינג נגדי'
export const ANTAGONIST_CUE_MAX_LENGTH = 120

export type AntagonistPattern = 'push' | 'pull' | 'biceps' | 'triceps'

/** The only four cues: short Hebrew actions, no jargon, no parentheses. */
export const ANTAGONIST_CUES: Readonly<Record<AntagonistPattern, string>> = {
  push: 'משוך מרפקים אחורה והצמד שכמות חזק',
  pull: 'הצמד כפות ידיים מול החזה ולחץ חזק פנימה',
  biceps: 'יישר ידיים חזק לצד הגוף ונעל מרפקים',
  triceps: 'כופף מרפקים ועשה "שרירים" חזק',
}

/**
 * Not applicable (no posing at all): legs, core / abs, hangs and balance
 * holds, lateral raises, mobility. Checked first, so a hanging core drill or
 * a handstand hold never reads as pull / push.
 */
const NOT_APPLICABLE =
  /סקוואט|בולגרי|squat|rdl|דדליפט|רומני|deadlift|פיסטול|pistol|shrimp|וול[-\s]*סיט|wall\s*sit|ג'?אמפ|jump|לאנג|lunge|מכרע|nordic|נורדי|leg\s*curl|כפיפת\s*ברכיים|hamstring|המסטרינג|toes?\s*to\s*bar|\bttb\b|הרמת\s*(רגליים|ברכיים)|הרמות|וישרים|windshield|hollow|הולו|בטן|פלאנק|plank|dragon\s*flag|human\s*flag|דגל|תלי[יה]|\bhang|dead\s*hang|הרחקות(?!\s*כתף\s*אחורית)|lateral\s*raise|side\s*raise|חתירה\s*זקופה|upright\s*rows?|l-?sit|פלאנש\s*מקופל|tuck\s*planche|(?<!ב)עמידת\s*(ידיים|עורב)|handstand(?![\s-]*push)|\bcrow\b|טוויסט|twist|גשר\s*ישבן|glute\s*bridge|farmer|החזקת\s*משקולות|קפיצות|סיומת|stretch|split|שפגאט/i

const RULES: readonly { pattern: AntagonistPattern; re: RegExp }[] = [
  { pattern: 'triceps', re: /skull|פשיטו?ת\s*מרפקים|kick\s*-?backs?|טרייספס|טריצפס|tricep|french\s*press|pushdown/i },
  { pattern: 'biceps', re: /כפיפ(ת|ות)\s*מרפקים|פטיש|hammer|zottman|זוטמן|ביספס|בייספס|biceps?|\bcurls?\b/i },
  {
    pattern: 'pull',
    // Weighted chin-ups ("מתח בנות עם משקל") are a pull: palms-together squeeze.
    re: /מתח בנות|מתח|כתף\s*אחורית|rear\s*delt|סופינציה|פרונציה|חתיר|\brows?\b|pull[-\s]*ups?|chin[-\s]*ups?|chest\s*to\s*bar|high\s*pull|muscle[-\s]*ups?|archer(?![\s-]*push)|\boac\b|one[-\s]*arm\s*chin/i,
  },
  {
    pattern: 'push',
    re: /מקבילים|\bdips?\b|שכיבות\s*(סמיכה|שמיכה)|push[-\s]*ups?|פלאנש|planche|pike|פייק|hspu|לחיצת\s*(כתפיים|ארנולד)|arnold|shoulder\s*press|לחיצת\s*חזה|bench\s*press/i,
  },
]

/** Old auto-saved anatomical defaults (pre-cleanup) — cleared so the clean cues apply. */
const LEGACY_CUE_RE = /\(5–10 שנ׳\)|כיווץ\s*(גב|יד|חזה|ארבע|המסטרינג|השריר)|גב עליון|המסטרינג|ישבן|ארבע-ראשי|רחב גבי|כתף אחורית/

export type AntagonistRecommendation = { pattern: AntagonistPattern; cue: string }

/** One of the four cues for push / pull / biceps / triceps work; null = not applicable. */
export function recommendAntagonist(name: string): AntagonistRecommendation | null {
  const text = name.normalize('NFKC')
  if (!text.trim() || NOT_APPLICABLE.test(text)) return null
  for (const rule of RULES) {
    if (rule.re.test(text)) return { pattern: rule.pattern, cue: ANTAGONIST_CUES[rule.pattern] }
  }
  return null
}

/** Stored per-exercise preference (snake_case = the synced JSONB shape). */
export type AntagonistPref = {
  exercise_name: string
  show_antagonist_posing: boolean
  /** Custom cue override; '' / undefined = use the auto recommendation. */
  antagonist_cue?: string
  updatedAt: string
}

export type AntagonistState = Record<string, AntagonistPref>

export type ResolvedAntagonist = {
  show: boolean
  cue: string
  /** '' when the exercise has no recommended cue (custom-only). */
  recommendedCue: string
  isCustom: boolean
  pattern: AntagonistPattern | null
}

export const antagonistKey = canonicalExerciseKey

/**
 * Effective setting for an exercise; null = not applicable (no recommended
 * cue and no custom one) — nothing is rendered for it. Unset = ON.
 */
export function resolveAntagonist(state: AntagonistState, name: string): ResolvedAntagonist | null {
  const rec = recommendAntagonist(name)
  const pref = state[antagonistKey(name)]
  const custom = pref?.antagonist_cue?.trim() ?? ''
  if (!rec && !custom) return null
  return {
    show: pref ? pref.show_antagonist_posing : true,
    cue: custom || rec!.cue,
    recommendedCue: rec?.cue ?? '',
    isCustom: custom.length > 0 && custom !== rec?.cue,
    pattern: rec?.pattern ?? null,
  }
}

/** Pure edit: write a new preference for `name` (keeps fields not in `patch`). */
export function withAntagonistPref(
  state: AntagonistState,
  name: string,
  patch: Partial<Pick<AntagonistPref, 'show_antagonist_posing' | 'antagonist_cue'>>,
  updatedAt = new Date().toISOString(),
): AntagonistState {
  const trimmedName = name.trim()
  if (!trimmedName) return state
  const key = antagonistKey(trimmedName)
  const current = resolveAntagonist(state, trimmedName)
  const prev = state[key]
  const recommended = current?.recommendedCue ?? ''
  const cue =
    patch.antagonist_cue !== undefined
      ? clampCue(patch.antagonist_cue)
      : (prev?.antagonist_cue ?? '')
  const next: AntagonistPref = {
    exercise_name: trimmedName,
    show_antagonist_posing: patch.show_antagonist_posing ?? current?.show ?? true,
    // Saving the recommendation verbatim stores no override, so future
    // mapping improvements still reach this exercise.
    antagonist_cue: cue && cue !== recommended ? cue : '',
    updatedAt: updatedAt > (prev?.updatedAt ?? '') ? updatedAt : bump(prev!.updatedAt),
  }
  return { ...state, [key]: next }
}

function bump(iso: string): string {
  return new Date(Date.parse(iso) + 1).toISOString()
}

function clampCue(cue: string): string {
  return cue.replace(/\s+/g, ' ').trim().slice(0, ANTAGONIST_CUE_MAX_LENGTH)
}

/** Defensive parse of a local / remote payload. */
export function normalizeAntagonistState(raw: unknown): AntagonistState {
  const out: AntagonistState = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const value of Object.values(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue
    const v = value as Record<string, unknown>
    const name = typeof v.exercise_name === 'string' ? v.exercise_name.trim() : ''
    const updatedAt =
      typeof v.updatedAt === 'string' && !Number.isNaN(Date.parse(v.updatedAt))
        ? new Date(v.updatedAt).toISOString()
        : null
    if (!name || !updatedAt || typeof v.show_antagonist_posing !== 'boolean') continue
    const key = antagonistKey(name)
    const entry: AntagonistPref = {
      exercise_name: name,
      show_antagonist_posing: v.show_antagonist_posing,
      // Legacy auto-saved anatomical cues are dropped (deterministic on every device).
      antagonist_cue:
        typeof v.antagonist_cue === 'string' && !LEGACY_CUE_RE.test(v.antagonist_cue)
          ? clampCue(v.antagonist_cue)
          : '',
      updatedAt,
    }
    if (!out[key] || entry.updatedAt > out[key].updatedAt) out[key] = entry
  }
  return out
}

/** Per-exercise last-write-wins merge; returns `local` when nothing changes. */
export function mergeAntagonistState(
  local: AntagonistState,
  remote: AntagonistState,
): AntagonistState {
  let changed = false
  const next = { ...local }
  for (const [key, entry] of Object.entries(remote)) {
    const prev = next[key]
    if (!prev || entry.updatedAt > prev.updatedAt) {
      next[key] = entry
      changed = true
    }
  }
  return changed ? next : local
}
