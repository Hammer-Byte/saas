import { callTool, TOOL_DEFINITIONS } from "../../mcp/tools.js";

const SERVER_INFO = { name: "hammerbyte", version: "1.0.0" };
const PROTOCOL_VERSION = "2024-11-05";

function ok(id, result) {
    return { jsonrpc: "2.0", id, result };
}

function err(id, code, message) {
    return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

export async function mcpPublic({ body, set }) {
    if (!body || typeof body !== "object" || body.jsonrpc !== "2.0" || !body.method) {
        set.status = 400;
        return err(null, -32600, "Invalid Request");
    }

    const { id, method, params } = body;

    // JSON-RPC notifications have no id — acknowledge and return nothing
    if (!("id" in body)) {
        set.status = 202;
        return;
    }

    if (method === "ping") {
        return ok(id, {});
    }

    if (method === "initialize") {
        return ok(id, {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: SERVER_INFO,
        });
    }

    if (method === "tools/list") {
        return ok(id, { tools: TOOL_DEFINITIONS });
    }

    if (method === "tools/call") {
        const name = params?.name;
        const args = params?.arguments ?? {};

        if (!name || typeof name !== "string") {
            return err(id, -32602, "Invalid params: name is required");
        }

        const result = await callTool(name, args);
        if (!result) {
            return err(id, -32601, `Tool not found: ${name}`);
        }

        return ok(id, result);
    }

    return err(id, -32601, "Method not found");
}
