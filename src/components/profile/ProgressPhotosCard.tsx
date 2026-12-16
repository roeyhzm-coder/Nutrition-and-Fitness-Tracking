import { useEffect, useRef, useState } from 'react'
import { Camera, Loader2, Lock, Trash2 } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { livePhotos, PHOTO_ANGLE_LABELS, PHOTO_ANGLES, type PhotoAngle, type ProgressPhoto } from '../../lib/coach'
import { loadPhoto, PhotoError, readPhotoPassword, removePhoto, setPhotoPassword, uploadPhoto } from '../../lib/progressPhotos'
import { localDateKey, parseLocalDateKey } from '../../lib/types'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'

function messageOf(error: unknown) {
  return error instanceof PhotoError ? error.message : 'משהו השתבש. נסה שוב.'
}

function dateHe(key: string) {
  return parseLocalDateKey(key).toLocaleDateString('he-IL')
}

/** Password once per device; photos are encrypted with it before they leave the device. */
export function PhotoPasswordForm({ existingPath, onReady }: { existingPath: string | null; onReady: () => void }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <form
      className="space-y-2 rounded-2xl bg-slate-50 p-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (busy || value.length < 6) return
        setBusy(true)
        setError('')
        setPhotoPassword(value, existingPath)
          .then(onReady)
          .catch((err: unknown) => setError(messageOf(err)))
          .finally(() => setBusy(false))
      }}
    >
      <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-700">
        <Lock className="mt-0.5 size-3.5 shrink-0 text-blue-600" strokeWidth={2} />
        {existingPath
          ? 'כדי לראות את התמונות במכשיר הזה, הזן את סיסמת התמונות שבחרת.'
          : 'בחר סיסמה לתמונות. הן מוצפנות במכשיר לפני ההעלאה, ובלי הסיסמה אי אפשר לפתוח אותן. שמור אותה במקום בטוח: אין דרך לשחזר.'}
      </p>
      <div className="flex gap-2">
        <input
          type="password"
          minLength={6}
          autoComplete={existingPath ? 'current-password' : 'new-password'}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="סיסמת תמונות"
          placeholder="לפחות 6 תווים"
          className="field min-w-0 flex-1"
        />
        <Button type="submit" variant="accent" disabled={busy || value.length < 6}>
          {busy ? 'בודק…' : 'אישור'}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      ) : null}
    </form>
  )
}

export function StoredPhoto({ path, alt }: { path: string; alt: string }) {
  const [state, setState] = useState<{ path: string; url?: string; error?: string }>({ path })
  useEffect(() => {
    let live = true
    loadPhoto(path)
      .then((url) => live && setState({ path, url }))
      .catch((err: unknown) => live && setState({ path, error: messageOf(err) }))
    return () => {
      live = false
    }
  }, [path])
  const current = state.path === path ? state : { path }
  return (
    <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-center text-[11px] text-muted">
      {current.url ? (
        <img src={current.url} alt={alt} className="size-full object-cover" />
      ) : current.error ? (
        <span className="px-2">{current.error}</span>
      ) : (
        <Loader2 className="size-5 animate-spin" strokeWidth={2} />
      )}
    </div>
  )
}

/** Upload button for one photo (disabled while a file is on its way). */
export function PhotoUploadButton({
  label,
  storageLabel,
  onUploaded,
  onError,
}: {
  label: string
  storageLabel: string
  onUploaded: (path: string) => void
  onError: (message: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-2 text-xs font-semibold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 disabled:opacity-50"
      >
        {busy ? <Loader2 className="size-3.5 animate-spin" strokeWidth={2} /> : <Camera className="size-3.5" strokeWidth={2} />}
        {busy ? 'מעלה…' : label}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setBusy(true)
          onError('')
          uploadPhoto(file, storageLabel)
            .then(onUploaded)
            .catch((err: unknown) => onError(messageOf(err)))
            .finally(() => setBusy(false))
        }}
      />
    </>
  )
}

function DateSelect({ value, dates, label, onChange }: { value: string; dates: string[]; label: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-xs text-muted">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 field">
        {dates.map((d) => (
          <option key={d} value={d}>
            {dateHe(d)}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Optional front / side / back photos per measurement, and a side-by-side comparison. */
export function ProgressPhotosCard() {
  const { coach, updateCoach } = useAppData()
  const photos = livePhotos(coach)
  const dates = [...new Set(photos.map((p) => p.date))]
  const [unlocked, setUnlocked] = useState(() => readPhotoPassword() != null)
  const [date, setDate] = useState(localDateKey())
  const [angle, setAngle] = useState<PhotoAngle>('front')
  const [newer, setNewer] = useState('')
  const [older, setOlder] = useState('')
  const [error, setError] = useState('')

  const newerDate = dates.includes(newer) ? newer : (dates[0] ?? '')
  const olderDate = dates.includes(older) ? older : (dates.at(-1) ?? '')
  const at = (d: string, a: PhotoAngle) => photos.find((p) => p.date === d && p.angle === a)

  function put(photo: Omit<ProgressPhoto, 'updatedAt'>) {
    updateCoach((prev) => ({
      ...prev,
      photos: {
        ...prev.photos,
        [`${photo.date}-${photo.angle}`]: { ...photo, updatedAt: new Date().toISOString() },
      },
    }))
  }

  function remove(photo: ProgressPhoto) {
    if (!window.confirm(`למחוק את התמונה (${PHOTO_ANGLE_LABELS[photo.angle]}, ${dateHe(photo.date)})? אי אפשר לשחזר.`)) return
    setError('')
    removePhoto(photo.path)
      .then(() => put({ date: photo.date, angle: photo.angle, path: photo.path, deleted: true }))
      .catch((err: unknown) => setError(messageOf(err)))
  }

  return (
    <Card title="תמונות התקדמות">
      {!unlocked ? (
        <PhotoPasswordForm existingPath={photos[0]?.path ?? null} onReady={() => setUnlocked(true)} />
      ) : (
        <div className="space-y-4">
          <div>
            <label className="block text-xs text-muted">
              תאריך הצילום
              <input type="date" value={date} max={localDateKey()} onChange={(e) => setDate(e.target.value)} className="mt-1 field" />
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {PHOTO_ANGLES.map((a) => {
                const photo = at(date, a)
                return photo ? (
                  <button
                    key={a}
                    type="button"
                    onClick={() => remove(photo)}
                    className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-2 text-xs font-semibold text-emerald-800"
                    aria-label={`מחיקת תמונה: ${PHOTO_ANGLE_LABELS[a]}`}
                  >
                    {PHOTO_ANGLE_LABELS[a]} ✓
                    <Trash2 className="size-3.5" strokeWidth={2} />
                  </button>
                ) : (
                  <PhotoUploadButton
                    key={a}
                    label={PHOTO_ANGLE_LABELS[a]}
                    storageLabel={`${date}-${a}`}
                    onError={setError}
                    onUploaded={(path) => put({ date, angle: a, path })}
                  />
                )
              })}
            </div>
            <p className="mt-2 text-xs text-muted">אותו מקום ואותה תאורה בכל פעם, כדי שההשוואה תהיה אמינה.</p>
          </div>

          {photos.length ? (
            <div className="space-y-2 border-t border-slate-200 pt-4">
              <div className="grid grid-cols-3 gap-1.5">
                {PHOTO_ANGLES.map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={angle === a}
                    onClick={() => setAngle(a)}
                    className={`min-h-10 rounded-xl text-xs font-bold ${angle === a ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}
                  >
                    {PHOTO_ANGLE_LABELS[a]}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {([
                  ['לפני', olderDate, setOlder],
                  ['אחרי', newerDate, setNewer],
                ] as const).map(([label, value, onChange]) => {
                  const photo = at(value, angle)
                  return (
                    <div key={label} className="space-y-2">
                      <DateSelect label={label} value={value} dates={dates} onChange={onChange} />
                      {photo ? (
                        <StoredPhoto path={photo.path} alt={`${PHOTO_ANGLE_LABELS[angle]}, ${dateHe(value)}`} />
                      ) : (
                        <div className="flex aspect-[3/4] items-center justify-center rounded-xl bg-slate-50 px-2 text-center text-[11px] text-muted">
                          אין תמונה מהזווית הזו בתאריך הזה
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>
      )}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </Card>
  )
}
