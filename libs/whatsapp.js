import { logger } from "@hammerbyte/utils";
import { ERRORS } from "../constants.js";

function getConfig() {
    const accessToken = String(Bun.env.WHATSAPP_ACCESS_TOKEN || "").trim();
    const phoneNumberId = String(Bun.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
    const businessAccountId = String(Bun.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "").trim();
    const apiVersion = String(Bun.env.WHATSAPP_API_VERSION || "v21.0").trim() || "v21.0";

    if (!accessToken || !phoneNumberId || !businessAccountId) {
        return { error: ERRORS.WHATSAPP_NOT_CONFIGURED };
    }

    return {
        accessToken,
        phoneNumberId,
        businessAccountId,
        apiVersion,
        graphBaseUrl: `https://graph.facebook.com/${apiVersion}`,
    };
}

function countTemplateParameters(component) {
    if (!component) {
        return 0;
    }
    if (Array.isArray(component.example?.body_text?.[0])) {
        return component.example.body_text[0].length;
    }
    if (Array.isArray(component.example?.header_text)) {
        return component.example.header_text.length;
    }
    const text = String(component.text || "");
    const matches = text.match(/\{\{\d+\}\}/g);
    return matches ? matches.length : 0;
}

function summarizeTemplate(template) {
    const components = Array.isArray(template.components) ? template.components : [];
    const header = components.find((component) => component.type === "HEADER");
    const body = components.find((component) => component.type === "BODY");
    const footer = components.find((component) => component.type === "FOOTER");

    return {
        id: template.id,
        name: template.name,
        language: template.language,
        status: template.status,
        category: template.category,
        header_text: header?.format === "TEXT" ? String(header.text || "") : null,
        header_param_count: header?.format === "TEXT" ? countTemplateParameters(header) : 0,
        body_text: body ? String(body.text || "") : "",
        body_param_count: countTemplateParameters(body),
        footer_text: footer ? String(footer.text || "") : null,
    };
}

async function graphRequest({ path, method = "GET", body = null }) {
    const config = getConfig();
    if (config.error) {
        return { error: config.error, status: 503 };
    }

    const response = await fetch(`${config.graphBaseUrl}${path}`, {
        method,
        headers: {
            Authorization: `Bearer ${config.accessToken}`,
            "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        const message =
            payload?.error?.message ||
            payload?.error?.error_user_msg ||
            `WhatsApp API request failed (${response.status})`;
        logger.error(`WhatsApp Graph API error: ${message}`);
        return { error: message, status: response.status >= 400 ? response.status : 502, payload };
    }

    return { data: payload, config };
}

export function isWhatsappConfigured() {
    return !getConfig().error;
}

export async function listMessageTemplates() {
    const config = getConfig();
    if (config.error) {
        return { error: config.error, status: 503 };
    }

    const result = await graphRequest({
        path: `/${config.businessAccountId}/message_templates?limit=100&fields=id,name,language,status,category,components`,
    });
    if (result.error) {
        return result;
    }

    const templates = (result.data?.data || [])
        .filter((template) => String(template.status || "").toUpperCase() === "APPROVED")
        .map(summarizeTemplate)
        .sort((left, right) => left.name.localeCompare(right.name));

    return { templates };
}

export async function sendTemplateMessage({
    to,
    templateName,
    languageCode,
    headerParameters = [],
    bodyParameters = [],
}) {
    const config = getConfig();
    if (config.error) {
        return { error: config.error, status: 503 };
    }

    const components = [];
    if (headerParameters.length) {
        components.push({
            type: "header",
            parameters: headerParameters.map((text) => ({
                type: "text",
                text,
            })),
        });
    }
    if (bodyParameters.length) {
        components.push({
            type: "body",
            parameters: bodyParameters.map((text) => ({
                type: "text",
                text,
            })),
        });
    }

    const result = await graphRequest({
        path: `/${config.phoneNumberId}/messages`,
        method: "POST",
        body: {
            messaging_product: "whatsapp",
            to,
            type: "template",
            template: {
                name: templateName,
                language: { code: languageCode },
                ...(components.length ? { components } : {}),
            },
        },
    });
    if (result.error) {
        return result;
    }

    const messageId = result.data?.messages?.[0]?.id || null;
    return { messageId, response: result.data };
}
