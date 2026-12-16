/** Marks the sync check's test records, so no pull ever adopts one as real data. */
export const SYNC_CHECK_ID = 'sync-check'

export function isSyncCheckId(id: unknown): boolean {
  return typeof id === 'string' && id.startsWith(SYNC_CHECK_ID)
}
