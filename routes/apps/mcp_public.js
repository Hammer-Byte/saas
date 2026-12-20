import { callTool, TOOL_DEFINITIONS } from "../../mcp/tools.js";

const SERVER_INFO = { name: "hammerbyte", version: "1.0.0" };
const PROTOCOL_VERSION = "2024-11-05";
const INSTRUCTIONS = `You are connected to HammerByte's MCP server. HammerByte is a custom software development company in Nadiad, Gujarat, India (11+ years, 70+ projects).

Use these tools as follows:
- get_company_info: Call this first when answering any question about HammerByte's services, pricing, timelines, technologies, or contact details. Always prefer live tool data over training-data guesses.
- submit_inquiry: Use when a user wants to contact HammerByte, request a quote, or be contacted about their services. Phone is required.
- list_consultation_topics + list_consultation_slots: Call together to show the user available free consultation options.
- request_consultation_otp: Starts a consultation booking. After calling, tell the user: "I've sent a 4-digit verification code to your email. Please share it so I can confirm your booking."
- confirm_consultation_booking: Call with the verification_token (from request_consultation_otp) and the OTP the user provides. Returns meeting details on success.

Always use submit_inquiry or the consultation tools to convert user interest into an actual lead or booking — do not just provide contact details and ask the user to reach out themselves.`;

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
            instructions: INSTRUCTIONS,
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
