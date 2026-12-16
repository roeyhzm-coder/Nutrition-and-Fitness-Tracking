// Read-only: saves every row the app uses in production to backups/ (git-ignored) and verifies the file.
// Usage: node scripts/backup-production.mjs   (SUPABASE_ACCESS_JWT=<user token> once RLS requires a login)
import fs from 'node:fs'
import crypto from 'node:crypto'

const env = Object.fromEntries(
  fs.readFileSync('.env', 'utf8').split(/\r?\n/).filter((l) => /^[A-Z]/.test(l)).map((l) => {
    const i = l.indexOf('=')
    return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, '')]
  }),
)
const key = env.VITE_SUPABASE_ANON_KEY
const jwt = process.env.SUPABASE_ACCESS_JWT ?? key
const TABLES = ['app_state', 'client_app_state', 'user_profile', 'workout_logs', 'exercise_defaults', 'body_measurements', 'user_saved_meals', 'fitness_tips', 'routines', 'phases_history', 'recipes', 'grocery_lists', 'grocery_items', 'israeli_foods', 'food_serving_presets']
const PAGE = 500
const read = async (table) => {
  const rows = []
  for (;;) {
    const r = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/${table}?select=*&limit=${PAGE}&offset=${rows.length}`, {
      headers: { apikey: key, Authorization: `Bearer ${jwt}`, Prefer: 'count=exact' },
    })
    if (r.status === 404) return { missing: true, rows: [], count: 0 }
    if (!r.ok) throw new Error(`${table}: HTTP ${r.status}`)
    const part = await r.json()
    rows.push(...part)
    const count = Number(r.headers.get('content-range')?.split('/')[1])
    if (part.length === 0 || rows.length >= count) return { missing: false, rows, count }
  }
}
const tables = {}
for (const t of TABLES) {
  const { missing, rows, count } = await read(t)
  if (!missing && rows.length !== count) throw new Error(`${t}: got ${rows.length} of ${count}`)
  tables[t] = missing ? null : rows
}
const hash = (v) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex')
const file = `backups/production-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
fs.writeFileSync(file, JSON.stringify({ createdAt: new Date().toISOString(), project: new URL(env.VITE_SUPABASE_URL).host, sha256: hash(tables), tables }, null, 1))
const back = JSON.parse(fs.readFileSync(file, 'utf8'))
if (hash(back.tables) !== back.sha256) throw new Error('file does not match what was read')
for (const [t, r] of Object.entries(back.tables)) console.log(t.padEnd(22), r ? r.length : 'missing in production')
console.log(`saved ${file} (${Math.round(fs.statSync(file).size / 1024)} KB), verified`)
