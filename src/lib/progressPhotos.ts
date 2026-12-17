/**
 * Progress photos: a private bucket, and each photo sits in the signed-in user's
 * own folder. The account login (RLS by auth.uid()) is the protection.
 */

import { currentUserId } from './auth'
import { isSupabaseConfigured, supabase } from './supabase'
import { uid } from './types'

export const PHOTO_BUCKET = 'progress-photos'
const MAX_SIDE = 1280

export class PhotoError extends Error {}

/** Smaller JPEG without the original file's metadata (location, device). */
async function shrink(file: File): Promise<Blob> {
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
  return blob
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
  const bucket = storage()
  const folder = currentUserId()
  if (!folder) throw new PhotoError('צריך להתחבר לחשבון כדי לשמור תמונות.')
  const path = `${folder}/${label}-${uid()}.jpg`
  const { error } = await bucket.upload(path, await shrink(file), { contentType: 'image/jpeg' })
  if (error) throw explain(error.message)
  return path
}

/** Object URL of a stored photo (cached for this visit). */
export async function loadPhoto(path: string): Promise<string> {
  const cached = urlCache.get(path)
  if (cached) return cached
  const { data, error } = await storage().download(path)
  if (error || !data) throw explain(error?.message ?? '')
  const url = URL.createObjectURL(data)
  urlCache.set(path, url)
  return url
}

export async function removePhoto(path: string): Promise<void> {
  const { error } = await storage().remove([path])
  if (error) throw explain(error.message)
  const url = urlCache.get(path)
  if (url) URL.revokeObjectURL(url)
  urlCache.delete(path)
}
