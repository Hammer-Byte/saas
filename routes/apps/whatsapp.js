import { t } from "elysia";
import { ERRORS } from "../../constants.js";
import {
    getWhatsappTemplates,
    sendWhatsappTemplate,
} from "../../services/whatsapp.js";

export default function (app) {
    return app
        .get("/templates", getWhatsappTemplates, {
            detail: {
                tags: ["WhatsApp"],
                summary: "List approved WhatsApp message templates",
            },
        })
        .post("/messages", sendWhatsappTemplate, {
            body: t.Object({
                phone: t.String({
                    minLength: 1,
                    maxLength: 32,
                    error: ERRORS.WHATSAPP_PHONE_REQUIRED,
                }),
                template_name: t.String({
                    minLength: 1,
                    maxLength: 512,
                    error: ERRORS.WHATSAPP_TEMPLATE_REQUIRED,
                }),
                language_code: t.String({
                    minLength: 1,
                    maxLength: 16,
                    error: ERRORS.WHATSAPP_LANGUAGE_REQUIRED,
                }),
                header_parameters: t.Optional(t.Array(t.String({ maxLength: 1024 }))),
                body_parameters: t.Optional(t.Array(t.String({ maxLength: 1024 }))),
            }),
            detail: {
                tags: ["WhatsApp"],
                summary: "Send a WhatsApp template message",
            },
        });
}
