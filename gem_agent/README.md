# GeM agent

Runs on your computer and does the GeM scanning for the server. The server only schedules scans; the agent takes them
one after another: it searches GeM with its own Firefox, sends every tender (bid document and scope-of-work files) to the
server one by one, and reports how many tenders there are (total) and how many it has dealt with (processed). A scan is
completed when both match. If the agent is closed or stops reporting for 5 minutes, the scan stays running and shows
"Waiting for an agent"; the next agent that starts carries on with it first (tenders already sent are skipped using
`sent_tenders.json`, so keep that file if you want a quick resume).

Needs [Bun](https://bun.sh) and Firefox.

```bash
cd gem_agent
bun install                                  # once
bun agent.js --token <your token>
```

Options: `--token` (or the `GEM_AGENT_TOKEN` environment variable), `--host` (default `https://hammerbyte.co.in`),
`--show` (show the browser window). With nothing scheduled the agent waits and checks again every 5 minutes.

## Sent tenders file

`gem_agent/sent_tenders.json` (created next to `agent.js`, local only, never uploaded) remembers every tender the agent has
sent: its categories and its GeM Start/End dates. When a tender shown on GeM is in the file with the same dates and category it
is not sent again; if its dates changed, or it was found for a new category, or it is not in the file, it is sent.
Deleting the file only means everything is sent once more.
