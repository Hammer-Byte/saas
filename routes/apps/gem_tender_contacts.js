import { t } from "elysia";
import {
    addGemTenderContact,
    deleteGemTenderContact,
    getGemTenderContacts,
} from "../../services/gem_tender_contacts.js";

const TAGS = ["GEM Tender Contacts"];

export default function (app) {
    return app
        .get("/", getGemTenderContacts, {
            query: t.Object({ gem_tender_id: t.Numeric({ minimum: 1 }) }),
            detail: { tags: TAGS, summary: "Contacts saved on a tender (AI found or added by hand)" },
        })
        .post("/", addGemTenderContact, {
            body: t.Object({
                gem_tender_id: t.Integer({ minimum: 1 }),
                name: t.String({ maxLength: 160 }),
                designation: t.String({ maxLength: 160 }),
                email: t.String({ maxLength: 255 }),
                phone: t.String({ maxLength: 64 }),
            }),
            detail: { tags: TAGS, summary: "Add a contact to a tender" },
        })
        .delete("/:id", deleteGemTenderContact, {
            params: t.Object({ id: t.Numeric() }),
            detail: { tags: TAGS, summary: "Delete a contact from a tender" },
        });
}
