import { t } from "elysia";
import {
    addGemVendorDocument,
    deleteGemVendorDocument,
    mergeGemVendorDocuments,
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
        .post("/merge", mergeGemVendorDocuments, {
            body: t.Object({
                vendor_id: t.Numeric({ minimum: 1 }),
                document_ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
            }),
            detail: {
                tags: ["GEM Vendor Documents"],
                summary: "Merge vendor PDFs into one download (ordered)",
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
