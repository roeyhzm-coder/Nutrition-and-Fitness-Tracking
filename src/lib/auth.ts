/**
 * Google sign-in through Supabase Auth. One sign-in per device: the session is
 * stored and refreshed by the SDK until the user signs out.
 *
 * The app keeps opening without a network: a device that signed in once is
 * remembered, so an access token that cannot be refreshed offline never locks
 * the user out of the data on the device. The cloud itself is protected by RLS.
 */

import { useSyncExternalStore } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase, SUPABASE_KEY, SUPABASE_URL } from './supabase'

type KnownUser = { id: string; email: string }

export type AuthState = {
  /** `gate`: ask for sign-in. `open`: show the app. */
  view: 'loading' | 'gate' | 'open'
  user: KnownUser | null
  /** The stored session was lost (revoked or expired for good): sync needs a new sign-in. */
  needsLogin: boolean
  error: string | null
}

const USER_KEY = 'tn.authUser.v1'
const SIGNED_OUT_KEY = 'tn.authSignedOut.v1'
const SETTINGS_TIMEOUT_MS = 4000

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value == null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* private mode: the session lives in memory for this visit */
  }
}

function readKnownUser(): KnownUser | null {
  try {
    const raw = JSON.parse(read(USER_KEY) ?? 'null') as Partial<KnownUser> | null
    return raw && typeof raw.id === 'string' ? { id: raw.id, email: String(raw.email ?? '') } : null
  } catch {
    return null
  }
}

/** The error Google or Supabase returned in the address after a failed sign-in. */
function redirectError(): string | null {
  const params = new URLSearchParams(`${location.search.slice(1)}&${location.hash.slice(1)}`)
  const code = params.get('error_description') ?? params.get('error')
  if (!code) return null
  return /denied/i.test(code) ? 'ההתחברות בוטלה.' : `ההתחברות נכשלה: ${code}`
}

const known = readKnownUser()
let state: AuthState = {
  view: !isSupabaseConfigured || known ? 'open' : 'loading',
  user: known,
  needsLogin: false,
  error: redirectError(),
}
const listeners = new Set<() => void>()

function set(patch: Partial<AuthState>): void {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

async function isGoogleEnabled(): Promise<boolean | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_KEY },
      signal: AbortSignal.timeout(SETTINGS_TIMEOUT_MS),
    })
    if (!res.ok) return null
    const body = (await res.json()) as { external?: { google?: boolean } }
    return body.external?.google === true
  } catch {
    return null
  }
}

function adopt(session: Session): void {
  const user: KnownUser = { id: session.user.id, email: session.user.email ?? '' }
  write(USER_KEY, JSON.stringify(user))
  write(SIGNED_OUT_KEY, null)
  set({ view: 'open', user, needsLogin: false, error: null })
}

/** No session on a device that never signed in. */
async function decideView(): Promise<void> {
  if (read(SIGNED_OUT_KEY)) return set({ view: 'gate' })
  // Before Google is switched on in Supabase (or with no network) there is
  // nothing to sign in to: the app opens with the data on this device.
  const enabled = await isGoogleEnabled()
  if (state.view === 'loading') set({ view: enabled ? 'gate' : 'open' })
}

if (supabase) {
  supabase.auth.onAuthStateChange((event, session) => {
    if (session) return adopt(session)
    if (event === 'SIGNED_OUT') {
      if (state.user) set({ needsLogin: true })
      return
    }
    if (event === 'INITIAL_SESSION') {
      if (!state.user) void decideView()
      else if (navigator.onLine) {
        // Still null with a working network: the session is gone, not just offline.
        void supabase!.auth.getSession().then(async ({ data }) => {
          if (!data.session && (await isGoogleEnabled())) set({ needsLogin: true })
        })
      }
    }
  })
}

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) return
  set({ error: null })
  const enabled = await isGoogleEnabled()
  if (enabled === null) return set({ error: 'אין חיבור לענן. בדוק את הרשת ונסה שוב.' })
  if (!enabled) return set({ error: 'ההתחברות עם Google עוד לא הופעלה ב-Supabase.' })
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${location.origin}/`, queryParams: { prompt: 'select_account' } },
  })
  if (error) set({ error: `ההתחברות נכשלה: ${error.message}` })
}

/** Signs out this device only. The data stored on it stays. */
export async function signOut(): Promise<void> {
  write(USER_KEY, null)
  write(SIGNED_OUT_KEY, '1')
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
