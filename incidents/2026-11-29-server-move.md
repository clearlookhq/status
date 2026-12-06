# Clearlook was unreachable while we moved servers
Status: resolved

From the evening of 28 November until about 13:30 UTC on 29 November, app.clearlook.dev did not answer: signing in, the dashboard, the tracking script and the AI connection all timed out. The cloud account that ran the server was suspended without warning, which took the server offline.

We moved Clearlook to a new server with another provider and restored it from the backup taken at 03:00 UTC on 28 November. Visits and events sent while the server was down did not arrive, so sites show a gap for those hours. The address stayed the same.

What changed: backups go to separate storage every night, settings every hour, and they can't be deleted for a week, a restore is tested every Monday, and this page now checks every 5 minutes. Before, its checker only ran every few hours, so the exact minute it started is not known.
