// Fills the owner's email into supabase/production-auth-and-rls.sql and copies it to the Windows clipboard.
// The email comes from the OWNER_EMAIL env var or, by default, from this repository's git config.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'

const email = (process.env.OWNER_EMAIL ?? execFileSync('git', ['config', 'user.email'], { encoding: 'utf8' })).trim()
if (!/^[^\s'@]+@[^\s'@]+$/.test(email) || email.endsWith('noreply.github.com')) {
  throw new Error('Set OWNER_EMAIL to the email of the account used to sign in to the app')
}
const sql = fs.readFileSync('supabase/production-auth-and-rls.sql', 'utf8').replaceAll('__OWNER_EMAIL__', email)
const file = `${process.env.TEMP}\\production-auth-and-rls.filled.sql`
fs.writeFileSync(file, sql, 'utf8')
const ps = (command) => execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' })
ps(`Set-Clipboard -Value (Get-Content -Raw -Encoding UTF8 '${file}')`)
const back = ps('[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw')
fs.rmSync(file)
const norm = (s) => s.replace(/\r/g, '').trim()
if (norm(back) !== norm(sql)) throw new Error('The clipboard does not match the file')
console.log(`copied ${sql.length} characters for ${email.replace(/^(..).*@/, '$1***@')}`)
