// The checker: one run checks every 5 minutes for almost 6 hours (GitHub's job limit), and a new run
// starts every hour, queued behind the last. GitHub's own "every 5 minutes" schedule only fired every
// 6 to 9 hours, so each check stood for hours of time.
//
// Publishes (commit the results, deploy the page) when any component changes state, and every 30
// minutes otherwise, so the page's history and "Checked at" stay fresh without a deploy per check.
import { execSync } from 'node:child_process'
import { round } from './check.mjs'

const EVERY = 5 * 60_000
const PUBLISH_EVERY = 30 * 60_000
const until = Date.now() + Number(process.env.WATCH_MINUTES ?? 340) * 60_000
const sh = (c) => execSync(c, { stdio: 'inherit' })

let last = ''
let published = 0
while (Date.now() < until) {
  const started = Date.now()
  try {
    const results = await round()
    sh('node scripts/build.mjs')
    const states = results.map((r) => r.id + r.state).join()
    if (states !== last || Date.now() - published >= PUBLISH_EVERY) {
      publish()
      published = Date.now()
      last = states
    }
  } catch (e) {
    console.error('round failed:', e)
  }
  const wait = EVERY - (Date.now() - started)
  if (Date.now() + wait >= until) break
  await new Promise((r) => setTimeout(r, Math.max(wait, 0)))
}
publish()

function publish() {
  try {
    sh('git add data')
    if (execSync('git diff --cached --quiet || echo changed').toString().trim()) {
      sh(`git commit -q -m "checks ${new Date().toISOString()}"`)
      // incidents may have been pushed meanwhile: keep theirs, then put ours on top
      sh('git pull -q --rebase -X theirs')
      sh('git push -q')
      sh('node scripts/build.mjs')
    }
    if (process.env.CLOUDFLARE_API_TOKEN) sh('npx -y wrangler@4.45.0 pages deploy dist --project-name clearlook-status --branch main --commit-dirty=true >/dev/null')
  } catch (e) {
    console.error('publish failed:', e.message)
  }
}
