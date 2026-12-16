/**
 * Progress photos. Each photo sits in the signed-in user's own folder, and is
 * also encrypted on this device
 * (AES-GCM, key derived from a password the user picks) before it is uploaded.
 * The password itself is never uploaded.
 */

import { currentUserId } from './auth'
import { isSupabaseConfigured, supabase } from './supabase'
import { uid } from './types'

export const PHOTO_BUCKET = 'progress-photos'
const PASSWORD_KEY = 'tn.photoPassword.v1'
const SALT_BYTES = 16
const IV_BYTES = 12
const ITERATIONS = 210_000
const MAX_SIDE = 1280

export class PhotoError extends Error {}

export function readPhotoPassword(): string | null {
  try {
    return localStorage.getItem(PASSWORD_KEY)
  } catch {
    return null
  }
}

const RECOVERY_KIND = 'progress-photos-recovery-key'

/** Content of the recovery key file. Whoever holds it can open the photos. */
export function photoRecoveryFile(password: string): string {
  return JSON.stringify(
    {
      kind: RECOVERY_KIND,
      version: 1,
      note: 'מפתח שחזור לתמונות ההתקדמות. מי שמחזיק בקובץ יכול לפתוח את התמונות. לשמור במקום פרטי.',
      createdAt: new Date().toISOString(),
      key: password,
    },
    null,
    2,
  )
}

export function readPhotoRecoveryFile(raw: string): string {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    data = null
  }
  const file = data as { kind?: unknown; key?: unknown } | null
  if (!file || file.kind !== RECOVERY_KIND || typeof file.key !== 'string' || !file.key) {
    throw new PhotoError('זה לא קובץ מפתח שחזור של התמונות.')
  }
  return file.key
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

async function encrypt(data: ArrayBuffer, password: string): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriveKey(password, salt), data)
  return new Blob([salt, iv, cipher], { type: 'application/octet-stream' })
}

async function decrypt(data: ArrayBuffer, password: string): Promise<ArrayBuffer> {
  const salt = new Uint8Array(data.slice(0, SALT_BYTES))
  const iv = new Uint8Array(data.slice(SALT_BYTES, SALT_BYTES + IV_BYTES))
  try {
    return await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      await deriveKey(password, salt),
      data.slice(SALT_BYTES + IV_BYTES),
    )
  } catch {
    throw new PhotoError('סיסמת התמונות לא מתאימה לתמונה הזו.')
  }
}

/** Smaller JPEG without the original file's metadata (location, device). */
async function shrink(file: File): Promise<ArrayBuffer> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new PhotoError('לא הצלחתי לקרוא את התמונה. נסה קובץ JPG או PNG.')
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!blob) throw new PhotoError('לא הצלחתי לעבד את התמונה.')
  return blob.arrayBuffer()
}

function storage() {
  if (!isSupabaseConfigured || !supabase) throw new PhotoError('אין חיבור לענן, ולכן אי אפשר לשמור תמונות.')
  return supabase.storage.from(PHOTO_BUCKET)
}

function explain(message: string): PhotoError {
  if (/bucket not found|row-level security|policy/i.test(message)) {
    return new PhotoError('אחסון התמונות עוד לא הוקם בענן. צריך להריץ פעם אחת את קובץ ההקמה של Supabase.')
  }
  return new PhotoError('הפעולה בענן נכשלה. בדוק את החיבור ונסה שוב.')
}

const urlCache = new Map<string, string>()

export async function uploadPhoto(file: File, label: string): Promise<string> {
  const password = readPhotoPassword()
  if (!password) throw new PhotoError('צריך לבחור קודם סיסמת תמונות.')
  const bucket = storage()
  const body = await encrypt(await shrink(file), password)
  const folder = currentUserId()
  if (!folder) throw new PhotoError('צריך להתחבר כדי לשמור תמונות.')
  const path = `${folder}/${label}-${uid()}.bin`
  const { error } = await bucket.upload(path, body, { contentType: 'application/octet-stream' })
  if (error) throw explain(error.message)
  return path
}

async function fetchPhoto(path: string, password: string): Promise<string> {
  const { data, error } = await storage().download(path)
  if (error || !data) throw explain(error?.message ?? '')
  const plain = await decrypt(await data.arrayBuffer(), password)
  return URL.createObjectURL(new Blob([plain], { type: 'image/jpeg' }))
}

/** Object URL of the decrypted photo (cached for this visit). */
export async function loadPhoto(path: string): Promise<string> {
  const cached = urlCache.get(path)
  if (cached) return cached
  const password = readPhotoPassword()
  if (!password) throw new PhotoError('צריך להזין את סיסמת התמונות.')
  const url = await fetchPhoto(path, password)
  urlCache.set(path, url)
  return url
}

/** Save the password on this device; checked against a stored photo when there is one. */
export async function setPhotoPassword(password: string, existingPath: string | null): Promise<void> {
  if (existingPath) urlCache.set(existingPath, await fetchPhoto(existingPath, password))
  localStorage.setItem(PASSWORD_KEY, password)
}

export async function removePhoto(path: string): Promise<void> {
  const { error } = await storage().remove([path])
  if (error) throw explain(error.message)
  const url = urlCache.get(path)
  if (url) URL.revokeObjectURL(url)
  urlCache.delete(path)
}
