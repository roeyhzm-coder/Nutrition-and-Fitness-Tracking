/**
 * Email and password sign-in through Supabase Auth. One sign-in per device: the
 * session is stored and refreshed by the SDK until the user signs out.
 *
 * The app keeps opening without a network: a device that signed in once is
 * remembered, so an access token that cannot be refreshed offline never locks
 * the user out of the data on the device. The cloud itself is protected by RLS.
 */

import { useSyncExternalStore } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from './supabase'

/**
 * Open until the owner's account exists: shows "create account", and lets a
 * device continue without signing in. Turned off once the account is set up.
 */
export const ACCOUNT_SETUP = true
export const MIN_PASSWORD_LENGTH = 8

type KnownUser = { id: string; email: string }

export type AuthState = {
  /** `gate`: ask for sign-in. `open`: show the app. */
  view: 'loading' | 'gate' | 'open'
  user: KnownUser | null
  /** The stored session was lost (revoked or expired for good): sync needs a new sign-in. */
  needsLogin: boolean
  /** Arrived from the reset email: a new password is chosen before anything else. */
  recovery: boolean
  error: string | null
}

const USER_KEY = 'tn.authUser.v1'

function readKnownUser(): KnownUser | null {
  try {
    const raw = JSON.parse(localStorage.getItem(USER_KEY) ?? 'null') as Partial<KnownUser> | null
    return raw && typeof raw.id === 'string' ? { id: raw.id, email: String(raw.email ?? '') } : null
  } catch {
    return null
  }
}

function writeKnownUser(user: KnownUser | null): void {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
    else localStorage.removeItem(USER_KEY)
  } catch {
    /* private mode: the session lives in memory for this visit */
  }
}

/** Read before the SDK clears the address of an email link. */
const link = new URLSearchParams(`${location.search.slice(1)}&${location.hash.slice(1)}`)

const known = readKnownUser()
let state: AuthState = {
  view: !isSupabaseConfigured || known ? 'open' : 'loading',
  user: known,
  needsLogin: false,
  recovery: link.get('type') === 'recovery',
  error: link.has('error') ? 'הקישור מהמייל פג או כבר נוצל. אפשר לבקש קישור חדש.' : null,
}
const listeners = new Set<() => void>()

function set(patch: Partial<AuthState>): void {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

function adopt(session: Session): void {
  const user: KnownUser = { id: session.user.id, email: session.user.email ?? '' }
  writeKnownUser(user)
  set({ view: state.recovery ? 'gate' : 'open', user, needsLogin: false, error: null })
}

if (supabase) {
  const client = supabase
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') set({ recovery: true })
    if (session) return adopt(session)
    if (event === 'SIGNED_OUT') {
      if (state.user) set({ needsLogin: true })
      return
    }
    if (event === 'INITIAL_SESSION') {
      set({ recovery: false })
      if (!state.user) set({ view: 'gate' })
      else {
        // No session and no network error: it is gone, not just offline.
        void client.auth.getSession().then(({ data, error }) => {
          if (!data.session && !error) set({ needsLogin: true })
        })
      }
    }
  })
}

function messageFor(error: { message: string; code?: string; status?: number; name?: string }): string {
  const text = `${error.code ?? ''} ${error.message}`
  if (error.name === 'AuthRetryableFetchError' || /fetch|network/i.test(text)) return 'אין חיבור לענן. בדוק את הרשת ונסה שוב.'
  if (/invalid.*credentials/i.test(text)) return 'המייל או הסיסמה שגויים.'
  if (/not.confirmed/i.test(text)) return 'המייל עוד לא אושר. פתח את ההודעה שקיבלת, לחץ על הקישור שבה ונסה שוב.'
  if (/signup.*disabled|signups? not allowed/i.test(text)) return 'ההרשמה סגורה.'
  if (/already.*(registered|exists)/i.test(text)) return EXISTS
  if (/rate.?limit|security purposes/i.test(text)) return 'נשלחו יותר מדי בקשות. נסה שוב בעוד כמה דקות.'
  if (/same.password|different from the old/i.test(text)) return 'הסיסמה החדשה צריכה להיות שונה מהקודמת.'
  if (/weak|password should/i.test(text)) return `הסיסמה חלשה מדי. בחר סיסמה ארוכה יותר, עם אותיות ומספרים.`
  return `הפעולה נכשלה: ${error.message}`
}

const EXISTS = 'כבר יש חשבון עם המייל הזה. התחבר, או לחץ על "שכחתי סיסמה" כדי לבחור סיסמה חדשה.'

/** `error` in Hebrew, or null when it worked. */
type Result = { error: string | null }

const NOT_CONFIGURED: Result = { error: 'הענן לא מוגדר בגרסה הזו.' }

export async function signIn(email: string, password: string): Promise<Result> {
  if (!supabase) return NOT_CONFIGURED
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  return { error: error ? messageFor(error) : null }
}

/** `confirm`: a confirmation email was sent and has to be opened first. */
export async function signUp(email: string, password: string): Promise<Result & { confirm: boolean }> {
  if (!supabase) return { ...NOT_CONFIGURED, confirm: false }
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: `${location.origin}/` },
  })
  if (error) return { error: messageFor(error), confirm: false }
  // Supabase answers like this, without an email, when the address is taken.
  if (data.user && !data.user.identities?.length) return { error: EXISTS, confirm: false }
  return { error: null, confirm: !data.session }
}

export async function sendPasswordReset(email: string): Promise<Result> {
  if (!supabase) return NOT_CONFIGURED
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/` })
  return { error: error ? messageFor(error) : null }
}

/** Second half of the reset: the link signed the user in, now the password changes. */
export async function saveNewPassword(password: string): Promise<Result> {
  if (!supabase) return NOT_CONFIGURED
  const { error } = await supabase.auth.updateUser({ password })
  if (error) return { error: messageFor(error) }
  set({ recovery: false, view: 'open' })
  return { error: null }
}

/** Only while ACCOUNT_SETUP: opens the app for this visit. */
export function continueWithoutAccount(): void {
  if (ACCOUNT_SETUP) set({ view: 'open', error: null })
}

/** Signs out this device only. The data stored on it stays. */
export async function signOut(): Promise<void> {
  writeKnownUser(null)
  set({ view: 'gate', user: null, needsLogin: false })
  await supabase?.auth.signOut({ scope: 'local' })
}

export function currentUserId(): string | null {
  return state.user?.id ?? null
}

export function useAuth(): AuthState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state,
  )
}
