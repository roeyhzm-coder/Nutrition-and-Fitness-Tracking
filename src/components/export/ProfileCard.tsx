import { useState } from 'react'
import { useAppData } from '../../context/AppDataContext'
import {
  displayDecimal,
  formatKg,
  parseInteger,
  parsePositiveDecimal,
} from '../../lib/numericInput'
import {
  calcBmi,
  latestWeighInKg,
  SEX_LABELS,
  type Sex,
  type UserProfile,
} from '../../lib/types'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'
import { NumericInput } from '../ui/NumericInput'

type NumericKey =
  | 'age'
  | 'heightCm'
  | 'startWeightKg'
  | 'wristCm'
type TextKey = 'avoidFoods' | 'allergies' | 'supplements' | 'injuries'

const NUMERIC_FIELDS: ReadonlyArray<[NumericKey, string, number]> = [
  ['age', 'גיל', 0],
  ['heightCm', 'גובה (ס״מ)', 2],
  ['startWeightKg', 'משקל התחלתי (ק״ג)', 2],
  ['wristCm', 'פרק כף יד (ס״מ, פעם אחת)', 1],
]

const TEXT_FIELDS: ReadonlyArray<[TextKey, string, string]> = [
  ['avoidFoods', 'מאכלים שנמנעים מהם', 'למשל: בשר אדום, מטוגן'],
  ['allergies', 'אלרגיות / רגישויות מזון', 'למשל: לקטוז, אגוזים'],
  ['supplements', 'תוספי תזונה בשימוש שוטף', 'למשל: קריאטין 5ג׳, אבקת חלבון'],
  ['injuries', 'רגישויות מפרקיות / פציעות עבר', 'למשל: כתף ימין, ברך שמאל'],
]

type ProfileForm = Record<NumericKey | TextKey, string> & { sex: Sex | '' }

const inputClass = 'mt-1 field'

function toForm(p: UserProfile): ProfileForm {
  return {
    age: displayDecimal(p.age),
    heightCm: displayDecimal(p.heightCm),
    startWeightKg: displayDecimal(p.startWeightKg),
    wristCm: displayDecimal(p.wristCm),
    sex: p.sex ?? '',
    avoidFoods: p.avoidFoods,
    allergies: p.allergies,
    supplements: p.supplements,
    injuries: p.injuries,
  }
}

export function ProfileCard() {
  const { profile, setProfile, goal, weightLogs } = useAppData()
  const latestWeight = latestWeighInKg(weightLogs, [], [
    goal.startWeightKg,
    profile.startWeightKg,
  ])
  const latestWeighIn = [...weightLogs].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)).at(-1)
  const [form, setForm] = useState<ProfileForm>(() => toForm(profile))
  const [source, setSource] = useState(profile)
  const [saved, setSaved] = useState(false)

  if (source !== profile) {
    setSource(profile)
    setForm(toForm(profile))
  }

  const heightCm = parsePositiveDecimal(form.heightCm)
  const bmi = calcBmi(
    latestWeight ?? parsePositiveDecimal(form.startWeightKg),
    heightCm,
  )

  return (
    <Card title="נתונים אישיים ומדדים">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          setProfile({
            ...profile,
            age: parseInteger(form.age),
            heightCm,
            sex: form.sex || null,
            startWeightKg: parsePositiveDecimal(form.startWeightKg),
            wristCm: parsePositiveDecimal(form.wristCm),
            avoidFoods: form.avoidFoods.trim(),
            allergies: form.allergies.trim(),
            supplements: form.supplements.trim(),
            injuries: form.injuries.trim(),
          })
          setSaved(true)
          window.setTimeout(() => setSaved(false), 2000)
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          {NUMERIC_FIELDS.map(([key, label, decimals]) => (
            <label key={key} className="block text-xs text-muted">
              {label}
              <NumericInput
                decimals={decimals}
                value={form[key]}
                onChange={(next) => {
                  setForm((p) => ({ ...p, [key]: next }))
                }}
                placeholder="לא צוין"
              />
            </label>
          ))}
        </div>

        <label className="block text-xs text-muted">
          מין
          <select
            value={form.sex}
            onChange={(e) =>
              setForm((p) => ({ ...p, sex: e.target.value as Sex | '' }))
            }
            className={inputClass}
          >
            <option value="">לא צוין</option>
            {(Object.keys(SEX_LABELS) as Sex[]).map((key) => (
              <option key={key} value={key}>
                {SEX_LABELS[key]}
              </option>
            ))}
          </select>
        </label>

        <div className="rounded-2xl bg-slate-50 px-4 py-3">
          <p className="text-xs text-muted">משקל עדכני (מיומן השקילות)</p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-text">
            {latestWeight != null ? `${formatKg(latestWeight)} ק״ג` : '—'}
          </p>
          {latestWeighIn ? (
            <p className="mt-1 text-[11px] text-muted">
              נשקל ב-{new Date(latestWeighIn.loggedAt).toLocaleDateString('he-IL')}
            </p>
          ) : null}
        </div>

        <div className="rounded-2xl bg-slate-50 px-4 py-3">
          <p className="text-xs text-muted">BMI מחושב אוטומטית</p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-text">
            {bmi != null ? bmi.toFixed(1) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            לפי משקל עדכני
            {latestWeight != null ? ` (${formatKg(latestWeight)} ק״ג)` : ''} וגובה.
          </p>
        </div>

        <p className="text-[10px] text-muted">
          מדדים נשמרים מיידית ב-localStorage וב-Supabase. משקל עדכני נשלף
          מיומן השקילות.
        </p>
        {TEXT_FIELDS.map(([key, label, placeholder]) => (
          <label key={key} className="block text-xs text-muted">
            {label}
            <textarea
              rows={2}
              value={form[key]}
              onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))}
              placeholder={placeholder}
              className={`${inputClass} resize-y`}
            />
          </label>
        ))}
        <Button type="submit" className="w-full" variant="accent">
          {saved ? 'נשמר ✓' : 'שמור נתונים אישיים'}
        </Button>
      </form>
    </Card>
  )
}
