import { t } from "elysia";
import { addLeadEmailCommunication } from "../../services/lead_communications.js";

export default function (app) {
    return app.post("/emails", addLeadEmailCommunication, {
        body: t.Object({
            lead_id: t.Numeric({ minimum: 1 }),
            to: t.String({ minLength: 3, maxLength: 255 }),
            from: t.String({ minLength: 3, maxLength: 255 }),
            subject: t.String({ minLength: 1, maxLength: 512 }),
            body: t.String({ minLength: 1 }),
            files: t.Optional(t.Files()),
        }),
        detail: {
            tags: ["Lead Communications"],
            summary: "Add an email communication entry for a lead",
        },
    });
}
