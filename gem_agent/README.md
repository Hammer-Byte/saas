# GeM agent

Runs on your computer and does the GeM scanning for the server. The server only schedules scans; the agent takes them
one after another: it searches GeM with its own browser (Chrome, Edge or Firefox), sends every tender (bid document and scope-of-work files) to the
server one by one, and reports how many tenders there are (total) and how many it has dealt with (processed). A scan is
completed when both match. If the agent is closed or stops reporting for 5 minutes, the scan stays running and shows
"Waiting for an agent"; the next agent that starts carries on with it first (tenders already sent are skipped using
`sent_tenders.json`, so keep that file if you want a quick resume).

When the agent ends for any reason it closes its browser: Ctrl+C, terminal closed, `kill`, or a crash. The browser is also closed
after every scan failure and while the agent waits for the next scan. Only a hard kill (`kill -9`, power loss) cannot clean up;
if that happens, end the leftover driver and browser processes (`chromedriver`, `msedgedriver` or `geckodriver`, and their browser; on Windows, Task Manager).

Needs [Bun](https://bun.sh) and one of Chrome, Edge or Firefox (Windows, Linux or macOS). The matching driver is fetched
automatically the first time (internet needed). The agent always opens a **private window** (Chrome `--incognito`,
Edge `--inprivate`, Firefox private mode, which it checks), so no cookies or history are kept between scans.
`--browser chrome|edge|firefox` picks one; the default `auto` uses the first installed of Chrome, Edge, Firefox.

```bash
cd gem_agent
bun install                                  # once
bun gem_agent.js --token <your token>
```

If the token is expired or rejected, the agent asks for a new one in its terminal window (paste it and press Enter) and carries on;
the scan it was working on is picked up again. When the agent was started from `~/.config/gem-agent/env`, the new token is saved there too.

Options: `--token` (or the `GEM_AGENT_TOKEN` environment variable), `--host` (default `https://hammerbyte.co.in`),
`--browser`, `--show` (show the browser window). With nothing scheduled the agent waits and checks again every 5 minutes.

## Sent tenders file

`gem_agent/sent_tenders.json` (created next to `gem_agent.js`, local only, never uploaded) remembers every tender the agent has
sent: its categories and its GeM Start/End dates. When a tender shown on GeM is in the file with the same dates and category it
is not sent again; if its dates changed, or it was found for a new category, or it is not in the file, it is sent.
Deleting the file only means everything is sent once more.
