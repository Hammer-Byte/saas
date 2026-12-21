import { t } from "elysia";
import {
    addGemTenderEmail,
    getGemTenderEmail,
    getGemTenderEmails,
} from "../../services/gem_tender_emails.js";

const TAGS = ["GEM Tender Emails"];

export default function (app) {
    return app
        .get("/", getGemTenderEmails, {
            query: t.Object({ gem_tender_id: t.Numeric({ minimum: 1 }) }),
            detail: { tags: TAGS, summary: "Emails sent from a GEM tender (history)" },
        })
        .get("/:id", getGemTenderEmail, {
            params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
            detail: { tags: TAGS, summary: "One sent email including its HTML body" },
        })
        .post("/", addGemTenderEmail, {
            body: t.Object({
                gem_tender_id: t.Numeric({ minimum: 1 }),
                smtp_account_id: t.Optional(t.Numeric({ minimum: 1 })),
                to: t.String({ minLength: 1, maxLength: 2000 }),
                cc: t.Optional(t.String({ maxLength: 2000 })),
                subject: t.String({ minLength: 1, maxLength: 255 }),
                body_html: t.String({ minLength: 1, maxLength: 200000 }),
            }),
            detail: { tags: TAGS, summary: "Send an email from a GEM tender and record it" },
        });
}
