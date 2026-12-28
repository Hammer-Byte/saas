/** The server refuses the token (HTTP 401, or 403 for a missing authority): the agent cannot continue. */
export class AuthError extends Error {}

/** The scan is no longer this agent's (finished, failed by the server watch, or taken away): drop it. */
export class RunLostError extends Error {}

export function createApi({ host, token }) {
    let headers = { Cookie: `authentication_token=${token}` };

    async function call(path, { json, form } = {}) {
        const response = await fetch(`${host}/api/${path}`, {
            method: "POST",
            headers: json ? { ...headers, "Content-Type": "application/json" } : headers,
            body: json ? JSON.stringify(json) : form,
        });
        const body = await response.json().catch(() => null);
        if (response.status === 401 || (response.status === 403 && body?.error === "Missing authority")) {
            throw new AuthError(`The server rejected the token (HTTP ${response.status}). Check the token and the user's permissions.`);
        }
        if (response.status === 403 || response.status === 404) {
            throw new RunLostError(body?.error || "This scan is no longer running for this agent");
        }
        return { status: response.status, body };
    }

    return {
        /** Uses a new token from now on. */
        setToken(newToken) {
            headers = { Cookie: `authentication_token=${newToken}` };
        },
        /** The next scheduled scan, or null. */
        async claim() {
            const { status, body } = await call("gem-agent/claim", { json: {} });
            if (status !== 200) throw new Error(`claim failed (HTTP ${status})`);
            return body.run;
        },
        /** Counts + heartbeat. Returns true when the user pressed Stop. */
        async progress(runId, { total, processed, row }) {
            const { status, body } = await call(`gem-agent/runs/${runId}/progress`, { json: { total, processed, ...(row ? { row } : {}) } });
            if (status !== 200) throw new Error(body?.error || `progress failed (HTTP ${status})`);
            return !!body.stop;
        },
        async finish(runId, { error, stopped, released } = {}) {
            const { status, body } = await call(`gem-agent/runs/${runId}/finish`, { json: { ...(error ? { error: error.slice(0, 500) } : {}), ...(stopped ? { stopped: true } : {}), ...(released ? { released: true } : {}) } });
            return status === 200 ? body.status : null;
        },
        /** Sends one tender with its files. */
        ingest(form) {
            return call("gem-tenders/ingest", { form });
        },
    };
}
