/** The stair-step method: cycles are judged by the 7-day average weight only. */
const METHOD = `שיטת המדרגות — לפי ממוצע משקל של 7 ימים בלבד: עלייה איטית של 0.10–0.20 ק"ג בשבוע עד משקל היעד של המחזור הנוכחי. כשממוצע 7 הימים מגיע ליעד: חיטוב קצר של 4–6 שבועות (ירידה של 2–2.5 ק"ג), ואז עלייה איטית חדשה, מדרגה אחת גבוה יותר. חוזרים על זה עד אבן הדרך ב-2028 והיעד הסופי ב-2030. בפועל, חיטוב קצר אחד בשנה, עדיף באפריל-מאי. החיטוב האחרון עד 8% יהיה באביב 2030. היקפי מותן וכתפיים נמדדים פעם בחודש כרקע ליחס הגוף, ואינם קובעים מתי מחזור מסתיים.`

/** The user's target and method. */
const TARGET_AND_METHOD = `יעד סופי: 80 ק"ג · 8% שומן · יחס כתפיים:מותן 1.6 (מותן ~75, כתפיים ~120 ס"מ) · עד 30.06.2030.
אבן דרך: 77 ק"ג · 10% שומן · עד 31.12.2028.
אחרי היעד: המשך לפי הפוטנציאל, ללא תאריך.
${METHOD}
בקרה שנתית: כל דצמבר, לבדוק את היעד מול המדידות.`

/** Added to the home gym on 2026-12-18. */
const PARALLETTES = `מקבילונים מעץ (40 ס"מ, קוטר 38 מ"מ) — מאפשרים L-Sit על הרצפה, Deficit Wall HSPU ועבודת פלאנש`
const LIQUID_CHALK = 'מגנזיום נוזלי'

const EQUIPMENT = `מתקן כוח (מתח עם אחיזות ניטרליות למעלה, מקבילים, משענות ידיים; אין מקום לתרגילים עם רגליים ישרות קדימה כמו מתח ב-L-Sit) · ספסל מתכוונן · משקולות יד מתכווננות עד 24 ק"ג · מוט ישר + פלטות (~60 ק"ג) · חגורת משקל עם שרשרת · גומיית התנגדות · ${PARALLETTES} · ${LIQUID_CHALK}`

/** The methodology line every account started with (replaced once by the locked constitution). */
const OLD_METHODOLOGY = 'שיטת המאמן מבלוקים 1–2 נשמרת כבסיס: פירמידה הפוכה במשקל, עבודה מתפרצת, החזקות איזומטריות וסקילים. סדר בכל אימון: סקיל ← כוח ← השלמות היפרטרופיה.'

/** Locked long-term training constitution: how every workout and every block is built. */
export const TRAINING_CONSTITUTION = `מודל היברידי 80/20 — כוח והיפרטרופיה יחד, סקיל כוח אחד לבלוק:
- 70–80% מכל אימון: סקיל כוח פעיל אחד בלבד בפתיחת האימונים הרלוונטיים (לא רודפים אחרי 3–4 סקילים במקביל; סקילים שבתור, כמו פלאנש, נשארים בחוץ עד שמגיע תורם) + עוגני מורכבים כבדים קבועים כל השנה: מתח / מתח בסופינציה עם משקל, מקבילים עם משקל, דחיפה אנכית, חתירה כבדה, רגליים (ארבע-ראשי + ציר ירך). הם בונים כוח ומסת שריר יחד.
- 20–30% מכל אימון: 2–3 תרגילי בידוד ממוקדים למה שהמורכבים מפספסים (הרחקות לצדדים, חזה עליון בשיפוע 30°, ידיים ואמות, ליבה). אפס נפח זבל. גמישות ומוביליטי של הערב רצים ברקע ולא מתחרים על ההתאוששות.
מבנה שבועי החל מבלוק 4: רוטציית ליבה של 4 אימונים (משיכה A ← דחיפה A ← משיכה B ← דחיפה B), 6 תרגילים בכל אחד, עם חפיפה גבוהה בין A ל-B כך שכל קבוצת שרירים והסקיל הפעיל מקבלים בוודאות 2× בשבוע. יום 5 (משולב מתפרץ) הוא אימון בונוס אופציונלי בלבד בשבועות של 5 ימים, לשימור הפיצוץ, ולעולם לא דוחה את 4 אימוני הליבה.
רציפות בלוקים 70/30, בלי קפיצות באמצע בלוק: כל בלוק של 12 שבועות שומר ~70% מעוגני הליבה זהים לעומס מתקדם רב-שנתי, ומחליף רק 20–30% (מעבר לסקיל הבא בתור אחרי שליטה + 1–2 וריאציות משניות לשמירה על המפרקים לאורך שנים).
שושלת המאמן נשמרת: פירמידה הפוכה בהרמות המשוקללות הראשיות, עבודה מתפרצת, החזקות איזומטריות, וסדר סקיל ← כוח ← היפרטרופיה בכל אימון.`

/** Puts the locked constitution in place of the original methodology line. A methodology the user rewrote stays. */
export function withTrainingConstitution(text: string): string {
  return text.includes(OLD_METHODOLOGY) ? text.replace(OLD_METHODOLOGY, TRAINING_CONSTITUTION) : text
}

/**
 * Adds the parallettes and the liquid chalk to the end of a stored equipment list,
 * each only when the list does not have it. Nothing else in the text changes.
 * A text without an equipment section gets one at its end.
 */
export function withNewEquipment(text: string): string {
  const lines = text.split('\n')
  const head = lines.findIndex((l) => /^#{1,6}\s*ציוד/.test(l))
  let end = head < 0 ? -1 : lines.findIndex((l, i) => i > head && /^#{1,6}\s/.test(l))
  if (end < 0) end = lines.length
  const listed = head < 0 ? text : lines.slice(head, end).join('\n')
  const missing = [
    ...(/מקבילונ|parall?ette/i.test(listed) ? [] : [PARALLETTES]),
    ...(/מגנזיום|liquid\s*chalk/i.test(listed) ? [] : [LIQUID_CHALK]),
  ]
  if (!missing.length) return text
  if (head < 0) return `${text.trimEnd()}\n\n### ציוד\n${missing.join(' · ')}`
  let last = end - 1
  while (last > head && !lines[last]!.trim()) last -= 1
  const bullet = lines[last]!.match(/^\s*[-*•]\s+/)?.[0]
  if (last === head || bullet) lines.splice(last + 1, 0, ...missing.map((m) => `${bullet ?? ''}${m}`))
  else lines[last] = `${lines[last]!.trimEnd()} · ${missing.join(' · ')}`
  return lines.join('\n')
}

const LEAN_LINE = '6. רזה לאורך כל הדרך, ללא דיאטה קיצונית'
const UPKEEP = 'שימור (אחרי הגעה ליעד):'

/** Initial text of the goal block. Exported first, word for word; the user edits it freely in the profile screen. */
export const GOAL_DEFINITION_SEED = `## הגדרת היעד (מקור אמת)
### מטרה 1 — גוף: "אל יווני" קלאסי (Classic Aesthetic)
הצורה (קבועה):
1. V-Taper: כתף צדית מעוגלת + גב רחב + מותן צרה. יחס כתפיים:מותן ≥ 1.6
2. חזה עליון מלא ("שריון")
3. בטן עבה וגלויה + אלכסונים, מותן הדוקה (מותן ≤ ~80 ס"מ)
4. זרועות פרופורציונליות ואמות מפותחות (כלל קלאסי: זרוע ≈ צוואר ≈ שוק)
5. רגליים אתלטיות וחזקות
${LEAN_LINE}
7. גוף של אתלט: חזק ותפקודי
${TARGET_AND_METHOD}
תזונה: 160 ג' חלבון ביום, קריאטין 5 ג'. ללא ספירת קלוריות — כיול לפי ממוצע משקל שבועי.
${UPKEEP} ~3 אימונים בשבוע, כ-1/3 מהנפח, אותה עצימות. סקילים דורשים תרגול תכוף יותר.

### מטרה 2 — קליסטניקס ותנועה (חשיבות שווה)
סקילים: עמידת ידיים חופשית ו-HSPU, שפגאט רחב וקדמי, עליית כוח, דגל, פלאנש, פרונט לבר ועוד (לפי עץ המיומנויות) + גמישות, מוביליטי ושיווי משקל.
כלל: לכל היותר 1–2 סקילים בפוקוס בכל זמן נתון.
פוקוס נוכחי: עמידת ידיים + שפגאט רחב. כל השאר בתור.
סטטוס אמיתי (16.12.2026): עליית כוח — עדיין לא מבצע (כוח מספיק, חסרה טכניקת מעבר + מוט מתאים) · Wall HSPU טווח מלא — 1–2 חזרות בקושי · עמידת ידיים מול קיר עם רגל אחת באוויר — דקה · פיסטול — לא נוסה · שפגאט רחב — רחוק, התחיל ~10.12.2026.

### מתודולוגיה
${TRAINING_CONSTITUTION}

### ציוד
${EQUIPMENT}`

/** Replaces the waist-window method in a stored text with the stair-step one. Anything else stays. */
export function withStairStepMethod(text: string): string {
  return text.replace(/^שיטה — .*מותן.*$/m, METHOD)
}

/** Puts the new target, method and equipment into a stored text. Anything else the user wrote stays. */
export function withUpdatedGoal(text: string): string {
  let next = text.replace(/^6\. רזה: חי ב-10.*$/m, LEAN_LINE).replace('שימור (אחרי הגעה לתחנה):', UPKEEP)
  next = /^הגודל עולה בתחנות[\s\S]*?^שיטה: .*$/m.test(next)
    ? next.replace(/^הגודל עולה בתחנות[\s\S]*?^שיטה: .*$/m, TARGET_AND_METHOD)
    : next.includes(TARGET_AND_METHOD)
      ? next
      : `${TARGET_AND_METHOD}\n\n${next}`
  return /^### ציוד$/m.test(next)
    ? next.replace(/^### ציוד\n[\s\S]*?(?=\n\n|\n#|$(?![\s\S]))/m, `### ציוד\n${EQUIPMENT}`)
    : `${next.trimEnd()}\n\n### ציוד\n${EQUIPMENT}`
}
