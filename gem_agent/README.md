# GeM agent

Runs on your computer and does the GeM scanning for the server. The server only schedules scans; the agent takes them
one after another: it searches GeM with its own Firefox, sends every tender (bid document and scope-of-work files) to the
server one by one, and reports how many tenders there are (total) and how many it has dealt with (processed). A scan is
completed when both match. If the agent is closed or stops reporting for 5 minutes, the server marks the scan failed
(Retry on the History page schedules the same scan again).

Needs [Bun](https://bun.sh) and Firefox.

```bash
cd gem_agent
bun install                                  # once
bun agent.js --token <your token>
```

Options: `--token` (or the `GEM_AGENT_TOKEN` environment variable), `--host` (default `https://hammerbyte.co.in`),
`--show` (show the browser window). With nothing scheduled the agent waits and checks again every 5 minutes.
