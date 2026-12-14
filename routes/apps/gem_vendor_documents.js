import { t } from "elysia";
import {
    addGemVendorDocument,
    deleteGemVendorDocument,
    updateGemVendorDocument,
} from "../../services/gem_vendor_documents.js";
import { ERRORS } from "../../constants.js";

export default function (app) {
    return app
        .post("/", addGemVendorDocument, {
            body: t.Object({
                vendor_id: t.Numeric({ minimum: 1 }),
                file: t.File({ error: ERRORS.FILE_REQUIRED }),
                description: t.Optional(t.String({ maxLength: 512 })),
            }),
            detail: {
                tags: ["GEM Vendor Documents"],
                summary: "Create a document for a GEM vendor",
            },
        })
        .patch("/:id", updateGemVendorDocument, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                file: t.Optional(t.File()),
                description: t.Optional(t.String({ maxLength: 512 })),
            }),
            detail: {
                tags: ["GEM Vendor Documents"],
                summary: "Update description and optionally replace the file",
            },
        })
        .delete("/:id", deleteGemVendorDocument, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM Vendor Documents"],
                summary: "Delete a GEM vendor document",
            },
        });
}
