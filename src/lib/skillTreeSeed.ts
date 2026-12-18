/**
 * Seed for the skill tree: 9 calisthenics & mobility master tracks, 3-5 tiers
 * each (Tier 1 mastered → Tier 2 active / queued → Tiers 3-5 locked).
 * Every tier carries its measures (linked to the exercise names it puts in the
 * plan) and a Smart Slot Swap recipe.
 */

import type {
  SkillBranch,
  SkillIconKey,
  SkillMeasure,
  SkillNode,
  SkillSlotExercise,
  SkillSlotRecipe,
  SkillSlotRole,
  SkillSlotTarget,
  SkillTierStatus,
  SkillValue,
} from './skillTree'

import { WALL_HSPU_NAME } from '../data/workouts'

const EPOCH = '1970-01-01T00:00:00.000Z'
/** Block 3 tiers were already written into the plan when the block started. */
const IN_BLOCK_3 = '2026-11-15T00:00:00.000Z'

/** Tombstone time for the retired 5-branch seed (deterministic on every device). */
export const SKILL_SEED_MIGRATED_AT = '2026-11-17T00:00:00.000Z'
/**
 * Seed v2 (4 tracks in focus / 4 queued, strict 1-in-1-out recipes): every seed
 * track / tier last written before this time is reset to the seed (manual values kept).
 */
export const SKILL_SEED_V2_AT = '2026-11-17T10:30:00.000Z'
/**
 * Seed revision stamped on every seed track / tier. A seed entity without the
 * current revision (written by an older bundle, which drops unknown fields) is
 * reset to the seed on load — independent of its timestamp, so a stale client
 * can never resurrect an old tier state again. Bump when the seed changes.
 */
export const SKILL_SEED_REV = 11
/**
 * Floor timestamp for the current seed revision's migration.
 * Rev 6: the pull/dip station can't fit Front Lever rows → Front Lever queued
 * (equipment note), One-Arm Chin-Up joins focus next to Handstand.
 * Rev 7: content refresh only — Handstand stage 1 reads Morning Routine B
 * (no injected duplicate), Archer slot prescription 3×4-6 per side.
 * Rev 8: strict one exercise per stage, every stage owns exactly one
 * designated workout slot (lib/skillSlots) with an exact per-set target;
 * One-Arm Chin-Up and Handstand progressions rebuilt. Content refresh: every
 * track keeps its focus and every tier its status.
 * Rev 9: Muscle-Up owns the Pull Skill Slot of משיכה 3 (High Pull-ups →
 * Negative / Jumping / Strict Muscle-Up) and swaps Friday's High Pull-ups for
 * straight-bar dips; Splits stage 1 gets its Push 3 finisher; weighted chin-up
 * alias. Content refresh (status kept).
 * Rev 10: real status. The user does not perform muscle-ups (only stage 1 is
 * mastered, track queued); Handstand is on stage 4; Splits became two tracks,
 * middle split (focus) and front split (queued). Focus = Handstand + middle split.
 * Rev 11: Handstand was stored as 5/5 mastered while the real
 * level is 1-2 full Wall HSPU: stages 1-3 mastered, stage 4 active, stage 5 locked
 * (status reset, no plan rewind). Focus goes back to the seed's Handstand + middle
 * split; every other track (Planche included) is queued.
 */
export const SKILL_SEED_REV_AT = '2026-12-18T07:40:00.000Z'
/** Below this revision the seed's own focus / queue choice replaces the stored one, once. */
export const SKILL_FOCUS_RESET_BELOW = 11
/** Seed entities older than this revision are fully reset (rev 4: clean Stage 1 baseline). */
export const SKILL_FULL_RESET_BELOW = 4
/**
 * Targeted resets: tracks fully reset when coming from below the revision.
 * Other tracks only get the refreshed seed content (baselines) and keep their state.
 */
export const SKILL_TRACK_RESETS: Readonly<Record<number, readonly string[]>> = {
  5: ['sk-handstand'],
  10: ['sk-muscle-up', 'sk-handstand', 'sk-splits'],
}

/**
 * Status resets: the track and its tiers take the seed's status once. History,
 * slots and the plan stay as they are (no plan rewind); manual values are dropped
 * only on tiers that stop being mastered, so they are not promoted again at once.
 */
export const SKILL_STATUS_RESETS: Readonly<Record<number, readonly string[]>> = {
  11: ['sk-handstand'],
}

/**
 * Realistic start for a target (never at, or above, the target): reps ~50%,
 * holds of 30 s+ ~50% (rounded to 5 s), short holds ~20% (15 s → 3 s),
 * loads ~50% (rounded down to 2.5 kg). Distance-to-floor goals keep their own start.
 */
function startFor(metric: SkillMeasure['metricType'], target: SkillValue, own: SkillValue): SkillValue {
  const t = target.amount
  if (t == null || metric === 'gap_cm' || metric === 'body_stat') return own
  let amount: number
  switch (metric) {
    case 'duration_seconds':
      amount = t >= 30 ? Math.round((t * 0.5) / 5) * 5 : Math.max(1, Math.round(t * 0.2))
      break
    case 'weight_x_reps':
      amount = Math.floor((t * 0.5) / 2.5) * 2.5
      break
    default:
      amount = Math.max(1, Math.round(t * 0.5))
  }
  return { ...own, amount: Math.min(amount, t > 1 ? t - 1 : 0), reps: target.reps, sets: target.sets }
}

export type SkillTrackCategory = 'pull' | 'push' | 'mobility'
/** Training category of each seed track (badge on the card + list filter). */
export const SKILL_TRACK_CATEGORY: Readonly<Record<string, { kind: SkillTrackCategory; badge: string }>> = {
  'sk-front-lever': { kind: 'pull', badge: 'אימוני משיכה' },
  'sk-one-arm': { kind: 'pull', badge: 'משיכה' },
  'sk-muscle-up': { kind: 'pull', badge: 'משיכה + משולב' },
  'sk-core-flag': { kind: 'pull', badge: 'ליבה באימוני משיכה' },
  'sk-handstand': { kind: 'push', badge: 'אימוני דחיפה + בוקר B' },
  'sk-planche': { kind: 'push', badge: 'אימוני דחיפה' },
  'sk-pistol': { kind: 'push', badge: 'רגליים באימוני דחיפה' },
  'sk-splits': { kind: 'mobility', badge: 'ערב B' },
  'sk-front-split': { kind: 'mobility', badge: 'גמישות' },
}
const LEGACY_BRANCHES = ['st-muscle-up', 'st-front-lever', 'st-hspu-planche', 'st-one-arm', 'st-physique']
export const LEGACY_SEED_IDS: ReadonlySet<string> = new Set([
  ...LEGACY_BRANCHES,
  ...LEGACY_BRANCHES.flatMap((b) => [1, 2, 3].map((n) => `${b}-n${n}`)),
])

function val(amount: number | null, extra: { reps?: number; sets?: number } = {}): SkillValue {
  return { amount, reps: extra.reps ?? null, sets: extra.sets ?? null }
}

type SeedMeasure = Pick<SkillMeasure, 'label' | 'linkedExercise' | 'metricType' | 'baseline' | 'target'> & {
  source?: SkillMeasure['sourceType']
  /** Keep the written baseline instead of the ~50% realistic start. */
  fixed?: boolean
}

/** Same measure with its baseline kept exactly as written. */
const exact = (m: SeedMeasure): SeedMeasure => ({ ...m, fixed: true })

/** Workout measure: sets × reps (or seconds) from the logs. */
function setsReps(label: string, link: string, sets: number, from: number, to: number): SeedMeasure {
  return { label, linkedExercise: link, metricType: 'sets_x_reps', baseline: val(from, { sets }), target: val(to, { sets }) }
}
function weighted(label: string, link: string, from: [number, number], to: [number, number]): SeedMeasure {
  return {
    label,
    linkedExercise: link,
    metricType: 'weight_x_reps',
    baseline: val(from[0], { reps: from[1] }),
    target: val(to[0], { reps: to[1] }),
  }
}
function hold(
  label: string,
  link: string,
  from: number | null,
  to: number,
  opts: { sets?: number; source?: SkillMeasure['sourceType'] } = {},
): SeedMeasure {
  return {
    label,
    linkedExercise: link,
    metricType: 'duration_seconds',
    baseline: val(from, opts.sets ? { sets: opts.sets } : {}),
    target: val(to, opts.sets ? { sets: opts.sets } : {}),
    source: opts.source,
  }
}
function maxReps(label: string, link: string, from: number, to: number, source?: SkillMeasure['sourceType']): SeedMeasure {
  return { label, linkedExercise: link, metricType: 'max_reps', baseline: val(from), target: val(to), source }
}
function gap(label: string, link: string, from: number | null, to: number): SeedMeasure {
  return {
    label,
    linkedExercise: link,
    metricType: 'gap_cm',
    baseline: val(from),
    target: val(to),
    source: 'manual_benchmark',
  }
}

function ex(
  name: string,
  sets: number,
  reps: string,
  rest: string,
  notes = '',
  load?: { weight?: string; perSet?: [number | null, number][] },
): SkillSlotExercise {
  return {
    name,
    sets,
    reps,
    rest,
    notes,
    ...(load?.weight ? { weight: load.weight } : {}),
    ...(load?.perSet ? { perSet: load.perSet.map(([weightKg, r]) => ({ weightKg, reps: r })) } : {}),
  }
}
/** `sets` identical sets of `reps` at `kg` (null = bodyweight). */
function same(sets: number, kg: number | null, reps: number): [number | null, number][] {
  return Array.from({ length: sets }, (): [number | null, number] => [kg, reps])
}
function slot(
  target: SkillSlotTarget,
  role: SkillSlotRole,
  replaces: string,
  exercises: SkillSlotExercise[],
): SkillSlotRecipe {
  return { target, role, replaces, exercises }
}

function tier(
  branchId: string,
  order: number,
  tierStatus: SkillTierStatus,
  title: string,
  input: {
    prereq?: string
    note?: string
    measure?: SeedMeasure
    slot?: SkillSlotRecipe
    /** Several designated slots (e.g. Pull 3 + a complementary Friday slot). */
    slots?: SkillSlotRecipe[]
  } = {},
): SkillNode {
  const id = `${branchId}-t${order}`
  const slots = input.slots ?? (input.slot ? [input.slot] : [])
  return {
    id,
    branchId,
    title,
    note: input.note ?? '',
    order,
    tierStatus,
    prerequisites: input.prereq ?? '',
    measures: (input.measure ? [input.measure] : []).map((m, i) => ({
      id: `${id}-m${i + 1}`,
      label: m.label,
      sourceType: m.source ?? 'workout_exercise',
      linkedExercise: m.linkedExercise,
      metricType: m.metricType,
      bodyStat: null,
      baseline: m.fixed ? m.baseline : startFor(m.metricType, m.target, m.baseline),
      target: m.target,
      manual: null,
    })),
    slots,
    slotsAppliedAt: tierStatus === 'active' && slots.length ? IN_BLOCK_3 : null,
    progressions: [],
    updatedAt: EPOCH,
    seedRev: SKILL_SEED_REV,
  }
}

function track(
  id: string,
  order: number,
  icon: SkillIconKey,
  title: string,
  subtitle: string,
  status: SkillBranch['status'],
  nextUnlockTitle: string,
  holdNote?: string,
): SkillBranch {
  return {
    id,
    order,
    icon,
    title,
    subtitle,
    status,
    nextUnlockTitle,
    updatedAt: EPOCH,
    seedRev: SKILL_SEED_REV,
    ...(holdNote ? { holdNote } : {}),
  }
}

// Exercise-name aliases (`|`) used both for measures and for slot matching.
// Every tier has ONE measure and ONE slot recipe (strict 1 exercise per
// stage); the slot is resolved by lib/skillSlots (target + role = designated
// workout slot), which swaps the focused stage in 1-for-1 and restores the
// slot's Block 3 default when the track leaves focus.
const HIGH_PULL = 'מתח מתפרץ גבוה|High Pull'
const TUCK_ROWS = 'Tuck Front Lever Rows|חתירת פרונט לבר מקופל|Tuck FL Rows'
/** Weighted chin-ups; "מתח בנות עם משקל" (Pull 3 slot default) is the same exercise. */
const HEAVY_CHIN = 'מתח בסופינציה עם משקל|מתח בנות עם משקל'
/** Exercise name written into the plan for OAC weighted-chin stages (never the alias chain). */
const HEAVY_CHIN_NAME = 'מתח בסופינציה עם משקל'
const PSEUDO = 'Pseudo Planche|פסאודו'
const BULGARIAN = 'סקוואט בולגרי|Bulgarian'
const WIPERS = 'Windshield Wipers|וישרים'
const CTW_HS = 'עמידת ידיים חזה לקיר|Chest-to-Wall Handstand'
const ELEVATED_PIKE = 'Elevated Pike'
const FINISHER = 'סיומת גמישות לשפגאט'

const PIKE_NAME = 'לחיצת כתפיים Pike ברגליים מוגבהות (Elevated Pike Push-ups)'
const PSEUDO_NAME = 'שכיבות סמיכה פסאודו-פלאנש (Pseudo Planche Push-ups)'
const BULGARIAN_NAME = 'סקוואט בולגרי עם משקולות יד'
const WIPERS_NAME = 'וישרים על המוט (Hanging Windshield Wipers)'
const HIGH_PULL_NAME = 'מתח מתפרץ גבוה (High Pull-ups)'
const STRAIGHT_BAR_DIPS_NAME = 'מקבילים על מוט ישר (Straight Bar Dips)'

const chain = (...aliases: string[]) => aliases.join('|')

export const FRONT_LEVER_HOLD_NOTE = 'ממתין לציוד מתאים ל-Front Lever'

export function seedSkillBranches(): SkillBranch[] {
  return [
    track('sk-muscle-up', 1, 'muscleUp', 'Muscle-Up & Explosive Bar Mastery', 'משיכה מתפרצת ומאסל-אפ', 'queued_next_block', 'Strict Bar Muscle-Up נקי ללא קיפ'),
    track('sk-front-lever', 2, 'frontLever', 'Front Lever Mastery', 'פרונט לבר וכוח משיכה אופקי', 'queued_next_block', 'Tuck Front Lever Rows', FRONT_LEVER_HOLD_NOTE),
    track('sk-one-arm', 3, 'oneArm', 'One-Arm Chin-Up & Streetlifting Pull', 'מתח יד אחת ומשיכה מקסימלית', 'queued_next_block', 'מתח בסופינציה +35 ק"ג × 2'),
    track('sk-handstand', 4, 'handstand', 'Handstand & Freestanding HSPU', 'עמידת ידיים ולחיצה אנכית', 'active_focus', 'Freestanding HSPU'),
    track('sk-planche', 5, 'flame', 'Planche & Heavy Push Mastery', 'פלאנש ודחיפה כבדה', 'queued_next_block', 'Tuck Planche Hold'),
    track('sk-core-flag', 6, 'flag', 'Human Flag & Elite Core Compression', 'דגל אנושי, V-Sit וליבה', 'queued_next_block', 'Full L-Sit 3×20 שנ׳'),
    track('sk-pistol', 7, 'leg', 'Single-Leg Strength & Pistol Squat', 'שליטה ברגל אחת ופיסטול סקוואט', 'queued_next_block', 'Box Pistol Squat'),
    track('sk-splits', 8, 'stretch', 'שפגאט רחב', 'Middle Split: פתיחת מפשעה ומקרבים', 'active_focus', '25 ס"מ מהרצפה'),
    track('sk-front-split', 9, 'stretch', 'שפגאט קדמי', 'Front Split: מכופפי ירך והמסטרינג', 'queued_next_block', '20 ס"מ מהרצפה'),
  ]
}

/** One 6-minute mobility finisher; each tier swaps the previous tier's finisher. */
function finisher(stage: string, notes: string): SkillSlotRecipe {
  return slot('push', 'mobility_finisher_slot', FINISHER, [
    ex(`${FINISHER} - 6 דק׳ (${stage})`, 1, '6 דקות', '—', notes),
  ])
}

const pullSlot = (e: SkillSlotExercise) =>
  slot('pull', 'primary_strength_slot', chain(HEAVY_CHIN, 'Archer', TUCK_ROWS), [e])
const pullCoreSlot = (e: SkillSlotExercise) => slot('pull', 'accessory_core_slot', WIPERS, [e])
const comboSlot = (e: SkillSlotExercise) => slot('combo', 'explosive_skill_slot', HIGH_PULL, [e])
/** Muscle-Up focus: Friday's explosive slot trains the transition instead of a 3rd High Pull day. */
const muComboSlot = () =>
  comboSlot(
    ex(STRAIGHT_BAR_DIPS_NAME, 3, '6-8', '2 דקות', 'מעבר עליית הכוח: כתפיים מעל המוט, ירידה עד שהמוט בבטן העליונה.', {
      perSet: same(3, null, 6),
    }),
  )
/** All Handstand-track names so swap previews show the live occupant (e.g. Wall HSPU), not a hardcoded Pike. */
const PUSH_PRIMARY_CHAIN = chain(
  ELEVATED_PIKE,
  'Elevated Pike Push-ups',
  'לחיצת כתפיים Pike',
  'Wall HSPU',
  'Negative Wall HSPU',
  'Wall HSPU שלילי',
  'Chest-to-Wall HSPU',
  'Full Chest-to-Wall HSPU',
  'Freestanding HSPU',
  'Deficit Pike',
)
const pushSlot = (e: SkillSlotExercise) =>
  slot('push', 'primary_strength_slot', PUSH_PRIMARY_CHAIN, [e])
const pushHorizontalSlot = (e: SkillSlotExercise) =>
  slot('push', 'horizontal_secondary_slot', PSEUDO, [e])
const legsSlot = (e: SkillSlotExercise) => slot('push', 'legs_strength_slot', BULGARIAN, [e])

export function seedSkillNodes(): SkillNode[] {
  const mu = 'sk-muscle-up'
  const fl = 'sk-front-lever'
  const oa = 'sk-one-arm'
  const hs = 'sk-handstand'
  const pl = 'sk-planche'
  const cf = 'sk-core-flag'
  const ps = 'sk-pistol'
  const sp = 'sk-splits'
  const fs = 'sk-front-split'
  const MU2 = 'High Pull-ups לחזה / בטן עליונה'
  const MU3 = 'ירידות איטיות מעליית כוח (Negative Muscle-Up)'
  const MU4 = 'עליית כוח קופצת / גומייה (Jumping / Band Muscle-Up)'
  const MU5 = 'עליית כוח נקייה (Strict Muscle-Up)'
  const FL1 = 'Tuck Front Lever Hold'
  const FL2 = 'חתירת פרונט לבר מקופל (Tuck Front Lever Rows)'
  const FL3 = 'Advanced Tuck Front Lever Rows'
  const FL4 = 'Straddle / One-Leg Front Lever'
  const FL5 = 'Full Front Lever Hold'
  const OA3 = 'מתח קשת בסופינציה (Archer Chin-ups)'
  const OA4 = 'ירידה איטית ביד אחת (OAC Eccentrics)'
  const OA5 = 'מתח מלא ביד אחת (One-Arm Chin-Up)'
  const HS1 = 'עמידת ידיים חזה לקיר (Chest-to-Wall Handstand)'
  const HS3 = 'Wall HSPU שלילי איטי (5 שנ׳ ירידה)'
  const HS5 = 'Freestanding HSPU'
  const PL2 = 'Tuck Planche Hold'
  const PL3 = 'Advanced Tuck Planche Push-ups'
  const PL4 = 'Straddle Planche Hold'
  const PL5 = 'Full Planche Hold'
  const CF2 = 'Full L-Sit Hold'
  const CF3 = 'Dragon Flag'
  const CF4 = 'Tuck Human Flag'
  const CF5 = 'Full Human Flag'
  const PS2 = 'Box Pistol Squat (פיסטול לספסל)'
  const PS3 = 'Freestanding Pistol Squat'
  const PS4 = 'Weighted Pistol Squat (+10 ק"ג)'
  const PS5 = 'Advanced Shrimp Squat'
  return [
    // 1. Muscle-Up — Pull Skill Slot of משיכה 3 (Sun / Tue), 1 in / 1 out with the
    // slot's default (weighted chin-ups). Friday's explosive slot complements it
    // with straight-bar dips (the muscle-up transition) instead of repeating
    // the same High Pull-ups twice a week.
    tier(mu, 1, 'mastered', 'מתח מתפרץ גבוה (High Pull-ups) — 3×4', {
      measure: setsReps('High Pull-ups — חזרות מתפרצות', HIGH_PULL, 3, 2, 4),
      slots: [
        pullSlot(ex(HIGH_PULL_NAME, 3, '4', '2-3 דקות', 'משיכה מתפרצת לגובה בטן עליונה, ירידה בשליטה.', { perSet: same(3, null, 4) })),
        muComboSlot(),
      ],
    }),
    tier(mu, 2, 'queued', 'High Pull-ups לחזה / בטן עליונה — 3×5', {
      prereq: 'High Pull-ups 3×4',
      measure: setsReps('High Pull-ups לחזה — חזרות', MU2, 3, 2, 5),
      slots: [
        pullSlot(ex(MU2, 3, '5', '2-3 דקות', 'המוט מגיע לבטן העליונה, מרפקים נמשכים לאחור.', { perSet: same(3, null, 5) })),
        muComboSlot(),
      ],
    }),
    tier(mu, 3, 'locked', 'ירידות איטיות מעליית כוח (Negative Muscle-Up) — 3×3', {
      prereq: 'High Pull-ups לחזה 3×5',
      measure: setsReps('Negative Muscle-Up — חזרות', 'Negative Muscle-Up|ירידות איטיות מעליית כוח', 3, 1, 3),
      slots: [
        pullSlot(ex(MU3, 3, "3 (5 שנ' ירידה)", '3 דקות', 'קפיצה לתמיכה מעל המוט, ירידה איטית דרך המעבר עד תלייה.', { perSet: same(3, null, 3) })),
        muComboSlot(),
      ],
    }),
    tier(mu, 4, 'locked', 'עליית כוח קופצת / גומייה — 3×3', {
      prereq: 'Negative Muscle-Up 3×3',
      measure: setsReps('Jumping / Band Muscle-Up — חזרות', 'Jumping / Band Muscle-Up|עליית כוח קופצת', 3, 1, 3),
      slots: [
        pullSlot(ex(MU4, 3, '3', '3 דקות', 'עזרה מינימלית: גומייה דקה או קפיצה קטנה, מעבר מהיר של פרקי הידיים.', { perSet: same(3, null, 3) })),
        muComboSlot(),
      ],
    }),
    tier(mu, 5, 'locked', 'עליית כוח נקייה (Strict Muscle-Up) — 3×3', {
      prereq: 'Jumping / Band Muscle-Up 3×3',
      measure: setsReps('Strict Muscle-Up — חזרות נקיות', 'Strict Muscle-Up|עליית כוח נקייה', 3, 0, 3),
      slots: [
        pullSlot(ex(MU5, 3, '3', '3-4 דקות', 'בלי קיפ: משיכה מתפרצת לבטן תחתונה ומעבר נקי.', { perSet: same(3, null, 3) })),
        muComboSlot(),
      ],
    }),

    // 2. Front Lever — Pull Skill Slot (needs a rings / low-bar setup: queued).
    tier(fl, 1, 'queued', "Tuck Front Lever Hold (3×20 שנ')", {
      measure: hold('Tuck Front Lever Hold', 'Tuck Front Lever Hold|החזקת פרונט לבר מקופל', 10, 20, { sets: 3 }),
      slot: pullSlot(ex(FL1, 3, '20 שניות', '2 דקות', '', { perSet: same(3, null, 20) })),
    }),
    tier(fl, 2, 'locked', 'Tuck Front Lever Rows (3×8)', {
      prereq: "Tuck FL Hold 3×20 שנ'",
      measure: setsReps('Tuck FL Rows — חזרות נקיות', TUCK_ROWS, 3, 4, 8),
      slot: pullSlot(ex(FL2, 3, '8', '2 דקות', '', { perSet: same(3, null, 8) })),
    }),
    tier(fl, 3, 'locked', 'Advanced Tuck Front Lever Rows (3×6, גב שטוח)', {
      prereq: 'Tuck FL Rows 3×8',
      measure: setsReps('Advanced Tuck FL Rows', FL3, 3, 3, 6),
      slot: pullSlot(ex(FL3, 3, '6', '2-3 דקות', 'גב שטוח, ירכיים בקו הגב.', { perSet: same(3, null, 6) })),
    }),
    tier(fl, 4, 'locked', "Straddle / One-Leg Front Lever (3×10 שנ')", {
      prereq: 'Advanced Tuck FL Rows 3×6',
      measure: hold('Straddle / One-Leg FL Hold', FL4, 3, 10, { sets: 3 }),
      slot: pullSlot(ex(FL4, 3, '10 שניות', '2-3 דקות', '', { perSet: same(3, null, 10) })),
    }),
    tier(fl, 5, 'locked', "Full Front Lever Hold (3×8 שנ')", {
      prereq: "Straddle FL 3×10 שנ'",
      measure: hold('Full Front Lever Hold', FL5, 2, 8, { sets: 3 }),
      slot: pullSlot(ex(FL5, 3, '8 שניות', '3 דקות', '', { perSet: same(3, null, 8) })),
    }),

    // 3. One-Arm Chin-Up — Pull Skill Slot (slot 2 of משיכה 3, default Archer Pull-ups).
    tier(oa, 1, 'queued', 'מתח בסופינציה עם משקל — 32.5 ק"ג × 2', {
      measure: exact(weighted('מתח סופינציה עם משקל', HEAVY_CHIN, [15, 2], [32.5, 2])),
      slot: pullSlot(
        ex(HEAVY_CHIN_NAME, 3, '2 / 4 / 6', '3 דקות', 'פירמידה הפוכה: 32.5×2, 27.5×4, 22.5×6. טווח מלא, סנטר מעל המוט.', {
          weight: '32.5 / 27.5 / 22.5 ק"ג',
          perSet: [
            [32.5, 2],
            [27.5, 4],
            [22.5, 6],
          ],
        }),
      ),
    }),
    tier(oa, 2, 'locked', 'מתח בסופינציה עם משקל — 35 ק"ג × 2', {
      prereq: 'מתח סופינציה +32.5 ק"ג × 2',
      measure: exact(weighted('מתח סופינציה עם משקל — 35 ק"ג', HEAVY_CHIN, [32.5, 2], [35, 2])),
      slot: pullSlot(
        ex(HEAVY_CHIN_NAME, 3, '2 / 4 / 6', '3 דקות', 'פירמידה הפוכה: 35×2, 30×4, 25×6.', {
          weight: '35 / 30 / 25 ק"ג',
          perSet: [
            [35, 2],
            [30, 4],
            [25, 6],
          ],
        }),
      ),
    }),
    tier(oa, 3, 'locked', 'מתח קשת בסופינציה (Archer Chin-ups) — 3×5 לכל צד', {
      prereq: 'מתח סופינציה +35 ק"ג × 2',
      measure: exact(setsReps('Archer Chin-ups — חזרות לכל צד', 'Archer Chin|מתח קשת בסופינציה', 3, 3, 5)),
      slot: pullSlot(ex(OA3, 3, '5 לכל צד', '2-3 דקות', 'אחיזת סופינציה, היד העובדת מושכת והשנייה רק מייצבת.', { perSet: same(3, null, 5) })),
    }),
    tier(oa, 4, 'locked', "ירידה איטית ביד אחת (OAC Eccentrics) — 3×3 לכל צד, 5 שנ' ירידה", {
      prereq: 'Archer Chin-ups 3×5 לכל צד',
      measure: exact(setsReps('OAC Eccentrics — חזרות לכל צד', 'OAC Eccentric|ירידה איטית ביד אחת|One-Arm Chin-Up Negatives', 3, 1, 3)),
      slot: pullSlot(ex(OA4, 3, "3 לכל צד (5 שנ' ירידה)", '3 דקות', 'עלייה בשתי ידיים, ירידה של 5 שניות ביד אחת.', { perSet: same(3, null, 3) })),
    }),
    tier(oa, 5, 'locked', 'מתח מלא ביד אחת (One-Arm Chin-Up) — חזרה נקייה לכל יד', {
      prereq: 'OAC Eccentrics 3×3 לכל צד',
      measure: exact(maxReps('One-Arm Chin-Up מלא — חזרות לכל יד', 'מתח מלא ביד אחת|Full One-Arm Chin-Up', 0, 1)),
      slot: pullSlot(ex(OA5, 3, '1 לכל יד', '4 דקות', '', { perSet: same(3, null, 1) })),
    }),

    // 4. Handstand & HSPU — stage 1 lives in Morning Routine B; stages 2-5 own the Push Skill Slot.
    tier(hs, 1, 'mastered', "עמידת ידיים חזה לקיר (Chest-to-Wall Handstand) — 60 שנ'", {
      measure: exact(hold('עמידת ידיים חזה לקיר', `${CTW_HS}|עמידת ידיים מול קיר`, 30, 60, { sets: 1, source: 'morning_routine' })),
      slot: slot('morningB', 'accessory_core_slot', `${CTW_HS}|עמידת ידיים מול קיר`, [
        ex(HS1, 1, '60 שניות', '—', 'סט נקי אחד של 60 שניות, חזה לקיר, גוף ישר.', { perSet: same(1, null, 60) }),
      ]),
    }),
    tier(hs, 2, 'mastered', 'לחיצת כתפיים Pike ברגליים מוגבהות (Elevated Pike Push-ups) — 3×8', {
      prereq: "עמידת ידיים חזה לקיר 60 שנ'",
      measure: exact(setsReps('Elevated Pike Push-ups — חזרות מלאות', ELEVATED_PIKE, 3, 5, 8)),
      slot: pushSlot(ex(PIKE_NAME, 3, '8', '2 דקות', 'טווח מלא, ראש מעבר לקו הידיים.', { perSet: same(3, null, 8) })),
    }),
    tier(hs, 3, 'mastered', "Wall HSPU שלילי איטי (5 שנ' ירידה) — 3×5", {
      prereq: 'Elevated Pike 3×8',
      measure: exact(setsReps('Wall HSPU שלילי — חזרות', 'Wall HSPU שלילי|Negative Wall HSPU', 3, 2, 5)),
      slot: pushSlot(ex(HS3, 3, '5', '2-3 דקות', 'ירידה של 5 שניות עד הראש, עלייה ברגליים / עזרה.', { perSet: same(3, null, 5) })),
    }),
    tier(hs, 4, 'active', 'Full Chest-to-Wall HSPU — 3×5', {
      prereq: 'Wall HSPU שלילי 3×5',
      measure: exact(setsReps('Chest-to-Wall HSPU — טווח מלא', 'Chest-to-Wall HSPU', 3, 1, 5)),
      slot: pushSlot(
        ex(WALL_HSPU_NAME, 4, "1-2 + ירידה איטית 5 שנ'", '2.5 דקות', 'בסוף כל סט: ירידה איטית אחת של 5 שניות. התקדמות: 4×2 נקי ← 4×3.', {
          perSet: same(4, null, 1),
        }),
      ),
    }),
    tier(hs, 5, 'locked', 'Freestanding HSPU — 3 חזרות רצופות', {
      prereq: 'Chest-to-Wall HSPU 3×5',
      measure: exact(maxReps('Freestanding HSPU — חזרות רצופות', HS5, 1, 3)),
      slot: pushSlot(ex(HS5, 3, '3', '3-4 דקות', '', { perSet: same(3, null, 3) })),
    }),

    // 5. Planche — Push horizontal slot (default: Pseudo Planche Push-ups).
    tier(pl, 1, 'queued', 'Pseudo Planche Push-ups בהישענות מקסימלית (2×8)', {
      measure: setsReps('Pseudo Planche Push-ups', PSEUDO, 2, 6, 8),
      slot: pushHorizontalSlot(ex(PSEUDO_NAME, 2, '8', '2 דקות', 'הישענות מקסימלית קדימה.', { perSet: same(2, null, 8) })),
    }),
    tier(pl, 2, 'locked', "Tuck Planche Hold (4×15 שנ')", {
      prereq: 'Pseudo Planche 2×8',
      measure: hold('Tuck Planche Hold', PL2, 5, 15, { sets: 4 }),
      slot: pushHorizontalSlot(ex(PL2, 4, '15 שניות', '2 דקות', '', { perSet: same(4, null, 15) })),
    }),
    tier(pl, 3, 'locked', 'Advanced Tuck Planche Push-ups (3×5)', {
      prereq: "Tuck Planche 4×15 שנ'",
      measure: setsReps('Advanced Tuck Planche Push-ups', 'Advanced Tuck Planche', 3, 2, 5),
      slot: pushHorizontalSlot(ex(PL3, 3, '5', '2-3 דקות', '', { perSet: same(3, null, 5) })),
    }),
    tier(pl, 4, 'locked', "Straddle Planche Hold (3×8 שנ')", {
      prereq: 'Advanced Tuck Planche Push-ups 3×5',
      measure: hold('Straddle Planche Hold', 'Straddle Planche', 2, 8, { sets: 3 }),
      slot: pushHorizontalSlot(ex(PL4, 3, '8 שניות', '3 דקות', '', { perSet: same(3, null, 8) })),
    }),
    tier(pl, 5, 'locked', "Full Planche Hold (3×5 שנ')", {
      prereq: "Straddle Planche 3×8 שנ'",
      measure: hold('Full Planche Hold', 'Full Planche', 1, 5, { sets: 3 }),
      slot: pushHorizontalSlot(ex(PL5, 3, '5 שניות', '3 דקות', '', { perSet: same(3, null, 5) })),
    }),

    // 6. Human Flag & Core — Pull core slot (default: Hanging Windshield Wipers).
    tier(cf, 1, 'queued', 'Hanging Windshield Wipers (3×10)', {
      measure: setsReps('Hanging Windshield Wipers', WIPERS, 3, 5, 10),
      slot: pullCoreSlot(ex(WIPERS_NAME, 3, '10', '1-2 דקות', 'רגליים ישרות בשליטה מלאה.', { perSet: same(3, null, 10) })),
    }),
    tier(cf, 2, 'locked', "Full L-Sit Hold (3×20 שנ')", {
      prereq: 'Windshield Wipers 3×10',
      measure: hold('Full L-Sit', 'Full L-Sit', 8, 20, { sets: 3 }),
      slot: pullCoreSlot(ex(CF2, 3, '20 שניות', '90 שניות', 'על מקבילים / רצפה, רגליים ישרות.', { perSet: same(3, null, 20) })),
    }),
    tier(cf, 3, 'locked', 'Dragon Flag מלא ונקי (3×6)', {
      prereq: "Full L-Sit 3×20 שנ'",
      measure: setsReps('Dragon Flag מלא', CF3, 3, 3, 6),
      slot: pullCoreSlot(ex(CF3, 3, '6', '2 דקות', '', { perSet: same(3, null, 6) })),
    }),
    tier(cf, 4, 'locked', "Tuck Human Flag (3×10 שנ' לכל צד)", {
      prereq: 'Dragon Flag 3×6',
      measure: hold('Tuck Human Flag — לכל צד', CF4, 3, 10, { sets: 3 }),
      slot: pullCoreSlot(ex(CF4, 3, '10 שניות לכל צד', '2-3 דקות', '', { perSet: same(3, null, 10) })),
    }),
    tier(cf, 5, 'locked', "Full Human Flag (3×8 שנ' לכל צד)", {
      prereq: "Tuck Flag 3×10 שנ' לכל צד",
      measure: hold('Full Human Flag', CF5, 2, 8, { sets: 3 }),
      slot: pullCoreSlot(ex(CF5, 3, '8 שניות לכל צד', '3 דקות', '', { perSet: same(3, null, 8) })),
    }),

    // 7. Pistol — Push legs slot (default: Bulgarian split squat).
    tier(ps, 1, 'queued', 'סקוואט בולגרי כבד (14 ק"ג בכל יד × 8 לרגל)', {
      measure: weighted('סקוואט בולגרי — ק"ג בכל יד', BULGARIAN, [8, 8], [14, 8]),
      slot: legsSlot(ex(BULGARIAN_NAME, 3, '8 לכל רגל', '2 דקות', '', { weight: '14 ק"ג בכל יד', perSet: same(3, 14, 8) })),
    }),
    tier(ps, 2, 'locked', 'Box Pistol Squat לספסל (3×5 לכל רגל)', {
      prereq: 'בולגרי 14 ק"ג × 8',
      measure: setsReps('Box Pistol Squat — לכל רגל', 'Box Pistol', 3, 2, 5),
      slot: legsSlot(ex(PS2, 3, '5 לכל רגל', '2 דקות', '', { perSet: same(3, null, 5) })),
    }),
    tier(ps, 3, 'locked', 'Freestanding Pistol Squat (3×5 לכל רגל)', {
      prereq: 'Box Pistol 3×5 לכל רגל',
      measure: setsReps('Pistol Squat — לכל רגל', 'Freestanding Pistol', 3, 2, 5),
      slot: legsSlot(ex(PS3, 3, '5 לכל רגל', '2 דקות', '', { perSet: same(3, null, 5) })),
    }),
    tier(ps, 4, 'locked', 'Weighted Pistol Squat (+10 ק"ג × 5)', {
      prereq: 'Pistol חופשי 3×5 לכל רגל',
      measure: weighted('Weighted Pistol Squat', 'Weighted Pistol', [4, 5], [10, 5]),
      slot: legsSlot(ex(PS4, 3, '5 לכל רגל', '2-3 דקות', '', { weight: '10 ק"ג', perSet: same(3, 10, 5) })),
    }),
    tier(ps, 5, 'locked', 'Advanced Shrimp Squat (3×5 לכל רגל)', {
      prereq: 'Weighted Pistol +10 ק"ג × 5',
      measure: setsReps('Advanced Shrimp Squat', 'Shrimp Squat', 3, 2, 5),
      slot: legsSlot(ex(PS5, 3, '5 לכל רגל', '2 דקות', '', { perSet: same(3, null, 5) })),
    }),

    // 8. Middle split: practised in evening routine B and the rest-day mini-session
    // (no workout slot). Distance to the floor is measured by hand.
    ...([
      [1, 'active', 40, 'פישוק על הקיר + Pancake + צפרדע'],
      [2, 'locked', 25, 'פישוק עמוק'],
      [3, 'locked', 15, 'שפגאט רחב עם תמיכת ידיים'],
      [4, 'locked', 5, 'כמעט מלא'],
    ] as const).map(([order, status, cm, name]) =>
      tier(sp, order, status, `${name}: עד ${cm} ס"מ מהרצפה`, {
        prereq: order === 1 ? '' : 'השלב הקודם',
        note: 'מתורגל בשגרת ערב B ובאימון הפוקוס של יום מנוחה. מודדים מרחק מפשעה מהרצפה.',
        measure: gap(`שפגאט רחב: מרחק מהרצפה (שלב ${order})`, '', null, cm),
      }),
    ),
    tier(sp, 5, 'locked', "שפגאט רחב מלא (30 שנ')", {
      prereq: '5 ס"מ מהרצפה',
      measure: hold('שפגאט רחב מלא', 'Middle Split', 0, 30, { source: 'manual_benchmark' }),
    }),

    // 9. Front split (queued): one 6-minute finisher after push sessions while in focus.
    tier(fs, 1, 'queued', 'Front Split (20 ס"מ מהרצפה)', {
      measure: gap('שפגאט קדמי: מרחק מהרצפה (שלב 1)', '', null, 20),
      slot: finisher('Couch + PNF', 'Couch Stretch 60 שנ׳ לכל רגל · PNF Hamstring (10 שנ׳ כיווץ, שחרור והעמקה).'),
    }),
    tier(fs, 2, 'locked', 'Front Split (5 ס"מ מהרצפה)', {
      prereq: 'Front Split 20 ס"מ מהרצפה',
      measure: gap('שפגאט קדמי: מרחק מהרצפה (שלב 2)', '', null, 5),
      slot: finisher('Front Split', 'Front Split עם בלוקים 60 שנ׳ לכל רגל · PNF Hamstring.'),
    }),
    tier(fs, 3, 'locked', 'שפגאט קדמי מלא בשתי הרגליים (30 שניות)', {
      prereq: 'Front Split 5 ס"מ מהרצפה',
      measure: hold('Full Front Split, לכל רגל', 'Full Front Split', 0, 30, { source: 'manual_benchmark' }),
      slot: finisher('Full Front Split', 'Full Front Split 2×30 שנ׳ לכל רגל.'),
    }),
  ]
}
