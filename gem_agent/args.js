import { color } from "./console.js";

export const DEFAULT_HOST = "https://hammerbyte.co.in";

const USAGE = `
Usage:
  bun agent.js --token <token>

Options:
  --token   your authentication token (or set GEM_AGENT_TOKEN); asked for when missing or expired
  --host    server address, default ${DEFAULT_HOST}
  --show    show the Firefox window instead of running it hidden
`;

function fail(message) {
    console.log(`${color.red(message)}\n${USAGE}`);
    process.exit(1);
}

export function readArgs(argv) {
    const values = {};
    for (let index = 0; index < argv.length; index++) {
        const arg = argv[index];
        if (arg === "--show") {
            values.show = true;
            continue;
        }
        const match = arg.match(/^--(token|host)(?:=(.*))?$/);
        if (!match) fail(`Unknown argument: ${arg}`);
        const value = match[2] ?? argv[++index];
        if (value === undefined) fail(`--${match[1]} needs a value`);
        values[match[1]] = value;
    }
    const token = String(values.token || Bun.env.GEM_AGENT_TOKEN || "").trim();
    // Without a token the agent asks for one (when it runs in a terminal).
    if (!token && !process.stdin.isTTY) fail("--token is required");
    const host = String(values.host || DEFAULT_HOST).trim().replace(/\/+$/, "");
    if (!/^https?:\/\/.+/i.test(host)) fail("--host must start with http:// or https://");
    return { token, host, show: !!values.show };
}
