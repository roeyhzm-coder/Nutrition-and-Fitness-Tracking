/**
 * Remembers, across visits, that this device holds edits the cloud has not
 * confirmed, and which cloud versions this device itself read or wrote.
 */

import type { SyncedAppState } from './appStateSync'

const UNSYNCED_KEY = 'tn.unsyncedEdits.v1'
const VERSIONS_KEY = 'tn.cloudVersions.v1'
const KEEP = 4

export function hasUnsyncedEdits(): boolean {
  try {
    return localStorage.getItem(UNSYNCED_KEY) === '1'
  } catch {
    return false
  }
}

export function setUnsyncedEdits(on: boolean): void {
  try {
    if (on) localStorage.setItem(UNSYNCED_KEY, '1')
    else localStorage.removeItem(UNSYNCED_KEY)
  } catch {
    /* private mode */
  }
}

function versions(): number[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(VERSIONS_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((v): v is number => typeof v === 'number') : []
  } catch {
    return []
  }
}

export function rememberCloudVersion(updatedAt: string): void {
  const at = Date.parse(updatedAt)
  if (!Number.isFinite(at)) return
  try {
    localStorage.setItem(VERSIONS_KEY, JSON.stringify([at, ...versions().filter((v) => v !== at)].slice(0, KEEP)))
  } catch {
    /* private mode */
  }
}

/** True when the cloud still holds the latest version this device read or wrote. */
export function isOwnCloudVersion(updatedAt: string): boolean {
  return versions().includes(Date.parse(updatedAt))
}

/* ---------------------------------------------------------------- what changed here */

type CloudState = Omit<SyncedAppState, 'updatedAt'>
type Base = { items: Record<string, Record<string, string>>; values: Record<string, string> }

const BASE_KEY = 'tn.syncBase.v1'
const LISTS = ['workoutPrograms', 'workoutTemplates', 'foodLogs', 'weightLogs', 'activityLogs', 'routines', 'focusTracks', 'savedMeals', 'foodCategories'] as const
const MAPS = ['consistencyDayMarks', 'lifestyleLogs'] as const
const VALUES = ['phase', 'goal', 'macroPresets', 'activeProgramId', 'profile'] as const

/** 53-bit string hash (cyrb53): enough to notice that an entry was edited. */
function hash(value: unknown): string {
  const text = JSON.stringify(value) ?? ''
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

type Entries = Record<string, unknown>

function entriesOf(state: CloudState, key: (typeof LISTS)[number] | (typeof MAPS)[number]): Entries {
  const value: unknown = state[key]
  if (Array.isArray(value)) return Object.fromEntries((value as Array<{ id: string }>).map((row) => [row.id, row]))
  return (value ?? {}) as Entries
}

/** Fingerprint of the state this device and the cloud last agreed on. */
export function saveSyncBase(state: CloudState): void {
  const base: Base = { items: {}, values: {} }
  for (const key of [...LISTS, ...MAPS]) {
    base.items[key] = Object.fromEntries(Object.entries(entriesOf(state, key)).map(([id, v]) => [id, hash(v)]))
  }
  for (const key of VALUES) base.values[key] = hash(state[key])
  try {
    localStorage.setItem(BASE_KEY, JSON.stringify(base))
  } catch {
    /* private mode or full storage: the merge then keeps both sides' entries */
  }
}

function readBase(): Base | null {
  try {
    const raw = JSON.parse(localStorage.getItem(BASE_KEY) ?? 'null') as Base | null
    return raw?.items && raw.values ? raw : null
  } catch {
    return null
  }
}

/** True once this device and the cloud have agreed on a state at least once. */
export function hasSyncBase(): boolean {
  return readBase() != null
}

function mergeEntries(cloud: Entries, own: Entries, base: Record<string, string>): Entries {
  const out: Entries = {}
  for (const [id, value] of Object.entries(cloud)) {
    if (id in own) out[id] = hash(own[id]) === base[id] ? value : own[id]
    else if (!(id in base)) out[id] = value // added on another device
    // else: deleted here since the last sync
  }
  for (const [id, value] of Object.entries(own)) {
    if (id in cloud) continue
    // Unchanged here and gone from the cloud = deleted on another device.
    if (!(id in base) || hash(value) !== base[id]) out[id] = value
  }
  return out
}

/**
 * Cloud state with everything this device added, edited or deleted since the
 * last sync applied on top. Null when there is no earlier sync to compare with.
 */
export function applyEditsToCloud(cloud: SyncedAppState, own: CloudState): SyncedAppState | null {
  const base = readBase()
  if (!base) return null
  const next: Record<string, unknown> = { ...cloud }
  for (const key of LISTS) next[key] = Object.values(mergeEntries(entriesOf(cloud, key), entriesOf(own, key), base.items[key] ?? {}))
  for (const key of MAPS) next[key] = mergeEntries(entriesOf(cloud, key), entriesOf(own, key), base.items[key] ?? {})
  for (const key of VALUES) if (base.values[key] !== hash(own[key])) next[key] = own[key]
  return next as SyncedAppState
}
