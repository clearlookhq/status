// One round of checks from outside Clearlook's server (go-to-market PRD 6.3): each component's
// answer and time, appended to data/checks.json (the last 48 hours) and rolled into data/days.json
// (90 days). Nothing here touches the server's own data.
//
// Uptime is counted in time, not in checks: the time since the last check is split, half to the
// last answer and half to this one. A gap over an hour (the checker itself didn't run) is not counted
// either way, so the page never guesses.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { COMPONENTS } from './components.mjs'

const BASE = process.env.CLEARLOOK_URL ?? 'https://app.clearlook.dev'
const SLOW_MS = 4000
export const MAX_GAP_S = 3600

async function probe(c) {
  const t = Date.now()
  try {
    const r = await fetch(BASE + c.url, { method: c.method ?? 'GET', headers: c.method === 'POST' ? { 'content-type': 'application/json' } : {}, body: c.method === 'POST' ? '{}' : undefined, signal: AbortSignal.timeout(10_000), redirect: 'manual' })
    const body = await r.text()
    const ms = Date.now() - t
    const up = c.ok(r.status, body)
    return { id: c.id, state: !up ? 'down' : ms > SLOW_MS ? 'slow' : 'up', status: r.status, ms }
  } catch (e) {
    return { id: c.id, state: 'down', status: 0, ms: Date.now() - t, error: String(e.name ?? e) }
  }
}

const read = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d)

/** add one check to a day table: counts, plus the seconds since the previous check and how many of them were down */
export function tally(days, id, at, state, prev, maxGap = MAX_GAP_S) {
  const d = ((days[id] ??= {})[at.slice(0, 10)] ??= { checks: 0, down: 0, slow: 0, secs: 0, down_secs: 0 })
  d.secs ??= 0
  d.down_secs ??= 0
  d.checks++
  if (state === 'down') d.down++
  if (state === 'slow') d.slow++
  if (prev) {
    const gap = (Date.parse(at) - Date.parse(prev.at)) / 1000
    if (gap > 0 && gap <= maxGap) {
      d.secs += gap
      d.down_secs += (gap / 2) * ((prev.state === 'down') + (state === 'down'))
    }
  }
}

export async function round() {
  // a down result is checked once more before it counts, so one lost packet isn't an outage
  const results = await Promise.all(COMPONENTS.map(async (c) => {
    let r = await probe(c)
    if (r.state === 'down') {
      await new Promise((x) => setTimeout(x, 15_000))
      r = await probe(c)
    }
    return r
  }))
  const at = new Date().toISOString()
  const checks = read('data/checks.json', [])
  const before = checks.at(-1)
  checks.push({ at, results })
  const cut = Date.now() - 48 * 3600_000
  writeFileSync('data/checks.json', JSON.stringify(checks.filter((x) => Date.parse(x.at) >= cut)))

  const days = read('data/days.json', {})
  for (const r of results) {
    const p = before?.results.find((x) => x.id === r.id)
    tally(days, r.id, at, r.state, p && { at: before.at, state: p.state })
  }
  for (const id of Object.keys(days)) for (const k of Object.keys(days[id])) if (Date.parse(k) < Date.now() - 91 * 86400_000) delete days[id][k]
  writeFileSync('data/days.json', JSON.stringify(days, null, 1))
  console.log(at, results.map((r) => `${r.id}:${r.state}:${r.status}:${r.ms}ms`).join(' '))
  return results
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await round()
