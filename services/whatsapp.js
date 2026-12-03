import { AUTHORITIES, ERRORS } from "../constants.js";
import { hasAuthority } from "../libs/app_page.js";
import {
    isWhatsappConfigured,
    listMessageTemplates,
    sendTemplateMessage,
} from "../libs/whatsapp.js";
import { getCurrentUser } from "./authentication.js";

export function canUseWhatsapp(currentUser) {
    if (!currentUser?.id) {
        return false;
    }
    if (currentUser.super_admin) {
        return true;
    }
    return hasAuthority(currentUser.authorities, AUTHORITIES.USE_PAGE_WHATSAPP);
}

export async function requireWhatsappUser({ cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: ERRORS.UNAUTHORIZED, currentUser: null };
    }
    if (!canUseWhatsapp(currentUser)) {
        set.status = 403;
        return { error: "You do not have access to WhatsApp", currentUser };
    }
    return { currentUser };
}

function normalizeRecipientPhone(value) {
    const digits = String(value || "").replace(/\D/g, "");
    if (!digits) {
        return { error: ERRORS.WHATSAPP_PHONE_REQUIRED };
    }
    if (digits.length < 10 || digits.length > 15) {
        return { error: "Enter a valid phone number with country code (10–15 digits)" };
    }
    return { value: digits };
}

function normalizeParameterList(values) {
    if (!Array.isArray(values)) {
        return [];
    }
    return values.map((value) => String(value ?? "").trim());
}

export async function getWhatsappTestPageData({ session }) {
    return {
        configured: isWhatsappConfigured(),
        canUse: canUseWhatsapp(session),
    };
}

export async function getWhatsappTemplates({ cookie, set }) {
    const { error, currentUser } = await requireWhatsappUser({ cookie, set });
    if (error) {
        return { error };
    }

    const result = await listMessageTemplates();
    if (result.error) {
        set.status = result.status || 502;
        return { error: result.error };
    }

    set.status = 200;
    return { templates: result.templates, currentUser };
}

export async function sendWhatsappTemplate({ body, cookie, set }) {
    const { error, currentUser } = await requireWhatsappUser({ cookie, set });
    if (error) {
        return { error };
    }

    const phone = normalizeRecipientPhone(body.phone);
    if (phone.error) {
        set.status = 400;
        return { error: phone.error };
    }

    const templateName = String(body.template_name || "").trim();
    if (!templateName) {
        set.status = 400;
        return { error: ERRORS.WHATSAPP_TEMPLATE_REQUIRED };
    }

    const languageCode = String(body.language_code || "").trim();
    if (!languageCode) {
        set.status = 400;
        return { error: ERRORS.WHATSAPP_LANGUAGE_REQUIRED };
    }

    const headerParameters = normalizeParameterList(body.header_parameters);
    const bodyParameters = normalizeParameterList(body.body_parameters);
    if (headerParameters.some((value) => !value) || bodyParameters.some((value) => !value)) {
        set.status = 400;
        return { error: "All template variable values are required" };
    }

    const result = await sendTemplateMessage({
        to: phone.value,
        templateName,
        languageCode,
        headerParameters,
        bodyParameters,
    });
    if (result.error) {
        set.status = result.status || 502;
        return { error: result.error };
    }

    set.status = 201;
    return {
        message: "WhatsApp template message sent",
        message_id: result.messageId,
        currentUser,
    };
}
