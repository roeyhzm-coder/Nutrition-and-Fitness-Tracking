/**
 * Antagonist posing ("פוזינג נגדי"): a short squeeze of the opposite muscle
 * between sets. Derived from the exercise name; nothing is stored.
 */

export type AntagonistPattern = 'push' | 'pull' | 'biceps' | 'triceps'

export const ANTAGONIST_CUES: Readonly<Record<AntagonistPattern, string>> = {
  push: 'משוך מרפקים אחורה והצמד שכמות חזק',
  pull: 'הצמד כפות ידיים מול החזה ולחץ חזק פנימה',
  biceps: 'יישר ידיים חזק לצד הגוף ונעל מרפקים',
  triceps: 'כופף מרפקים ועשה "שרירים" חזק',
}

/**
 * No posing: legs, core, hangs and balance holds, lateral raises, mobility.
 * Checked first, so a hanging core drill never reads as a pull.
 */
const NOT_APPLICABLE =
  /סקוואט|בולגרי|squat|rdl|דדליפט|רומני|deadlift|פיסטול|pistol|shrimp|וול[-\s]*סיט|wall\s*sit|ג['׳]?אמפ|jump|לאנג|lunge|מכרע|nordic|נורדי|leg\s*curl|כפיפת\s*ברכיים|hamstring|המסטרינג|toes?\s*to\s*bar|\bttb\b|הרמת\s*(רגליים|ברכיים)|הרמות|וישרים|windshield|hollow|הולו|בטן|פלאנק|plank|dragon\s*flag|human\s*flag|דגל|תלי[יה]|\bhang|הרחקות(?!\s*כתף\s*אחורית)|lateral\s*raise|side\s*raise|חתירה\s*זקופה|upright\s*rows?|l-?sit(?!\s*pull)|פלאנש\s*מקופל|tuck\s*planche|(?<!ב)עמידת\s*(ידיים|עורב)|handstand(?![\s-]*push)|\bcrow\b|טוויסט|twist|גשר\s*ישבן|glute\s*bridge|farmer|החזקת\s*משקולות|קפיצות|סיומת|stretch|מתיחת|split|שפגאט|שחי|swim/i

const RULES: readonly [AntagonistPattern, RegExp][] = [
  ['triceps', /skull|פשיטו?ת\s*מרפקים|kick\s*-?backs?|טרייספס|טריצפס|tricep|french\s*press|pushdown/i],
  ['biceps', /כפיפ(ת|ות)\s*מרפקים|פטיש|hammer|zottman|זוטמן|ביספס|בייספס|biceps?|\bcurls?\b/i],
  ['pull', /מתח(?!פ)|כתף\s*אחורית|rear\s*delt|חתיר|\brows?\b|pull[-\s]*ups?|chin[-\s]*ups?|chest\s*to\s*bar|high\s*pull|muscle[-\s]*ups?|\boac\b|one[-\s]*arm\s*chin/i],
  ['push', /מקבילים|\bdips?\b|שכיבות\s*(סמיכה|שמיכה)|push[-\s]*ups?|פלאנש|planche|pike|פייק|hspu|לחיצת\s*(כתפיים|ארנולד|חזה)|arnold|(shoulder|bench|chest)\s*press/i],
]

/** The cue for push / pull / biceps / triceps work; null = no posing for this exercise. */
export function antagonistCue(name: string): string | null {
  const text = name.normalize('NFKC')
  if (!text.trim() || NOT_APPLICABLE.test(text)) return null
  const rule = RULES.find(([, re]) => re.test(text))
  return rule ? ANTAGONIST_CUES[rule[0]] : null
}
