import { t } from "elysia";
import {
    GEM_TENDER_ELIGIBILITY_CHOICES,
    GEM_TENDER_FILING_MIN_DOCUMENTS,
    GEM_TENDER_PRIORITIES,
    GEM_TENDER_STAGES,
} from "../../constants.js";
import {
    bulkAssignGemTenders,
    bulkChangeGemTenderStages,
    bulkSetGemTenderCategory,
    bulkSetGemTenderEligibility,
    bulkSetGemTenderLock,
    getGemTenders,
    searchGemTenderList,
    startGemAdhocTenderScan,
    updateGemTender,
} from "../../services/gem_tenders.js";
import { addGemTenderFromApi } from "../../services/gem_tender_ingest.js";
import { fileGemTender } from "../../services/gem_tender_documents.js";

export default function (app) {
    return app
        .post("/ingest", addGemTenderFromApi, {
            body: t.Object({
                tender_id: t.String({ minLength: 10, maxLength: 40 }),
                bid_document: t.File(),
                sow_documents: t.Optional(t.Union([t.File(), t.Files()])),
                start_date_time: t.Optional(t.String({ maxLength: 40 })),
                end_date_time: t.Optional(t.String({ maxLength: 40 })),
                category_ids: t.Optional(t.String({ maxLength: 200 })),
                document_url: t.Optional(t.String({ maxLength: 1000 })),
                run_id: t.Optional(t.Numeric({ minimum: 1 })),
                page: t.Optional(t.Numeric({ minimum: 0 })),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "Add a tender from its bid and scope-of-work files (same rules as a scan, AI analysis included)",
            },
        })
        .get("/", getGemTenders, {
            query: t.Object({
                from: t.String({ minLength: 10, maxLength: 10 }),
                to: t.String({ minLength: 10, maxLength: 10 }),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "List GEM tenders in an end-date range",
            },
        })
        .get("/search", searchGemTenderList, {
            query: t.Object({
                q: t.String({ minLength: 2, maxLength: 128 }),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "Find GEM tenders by tender ID, buyer, category or assignee across all dates",
            },
        })
        .post("/bulk-change-stage", bulkChangeGemTenderStages, {
            body: t.Object({
                ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
                stage: t.Union([
                    t.Literal(GEM_TENDER_STAGES.READY_TO_START),
                    t.Literal(GEM_TENDER_STAGES.VENDORS_ASSIGNED),
                    t.Literal(GEM_TENDER_STAGES.WAITING_FOR_OEM_DOCS),
                    t.Literal(GEM_TENDER_STAGES.WAITING_FOR_HAMMERBYTE_DOCS),
                    t.Literal(GEM_TENDER_STAGES.WAITING_FOR_GEM),
                    t.Literal(GEM_TENDER_STAGES.QUOTE_REQUESTED),
                    t.Literal(GEM_TENDER_STAGES.QUOTE_READY),
                    t.Literal(GEM_TENDER_STAGES.PREPARING_DOCS),
                    t.Literal(GEM_TENDER_STAGES.DOCUMENTS_READY),
                ]),
                comment: t.String({ minLength: 1 }),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "Change stage for selected eligible GEM tenders (comment required)",
            },
        })
        .post("/bulk-eligibility", bulkSetGemTenderEligibility, {
            body: t.Object({
                ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
                eligibility: t.Union([
                    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.ELIGIBLE),
                    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.PROBABLY_ELIGIBLE),
                    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.IN_SCOPE),
                    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.INELIGIBLE),
                    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE),
                    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.REQUIRES_REVIEW),
                ]),
                comment: t.String({ minLength: 1 }),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "Mark selected GEM tenders eligible, not eligible or out of scope (negatives lock them)",
            },
        })
        .post("/bulk-category", bulkSetGemTenderCategory, {
            body: t.Object({
                ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
                tender_category_id: t.Union([t.Numeric({ minimum: 1 }), t.Null()]),
                comment: t.String({ minLength: 1 }),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "Set or clear the category on selected GEM tenders (comment required)",
            },
        })
        .post("/bulk-assign", bulkAssignGemTenders, {
            body: t.Object({
                ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
                assignee_user_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                assign_to_me: t.Optional(t.Boolean()),
                comment: t.String({ minLength: 1 }),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "Assign selected GEM tenders to one person, or unassign them with null (single email)",
            },
        })
        .post("/bulk-lock", bulkSetGemTenderLock, {
            body: t.Object({
                ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
                locked: t.Boolean(),
                comment: t.String({ minLength: 1 }),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "Super admin: unlock selected GEM tenders, or lock them again with their derived reason",
            },
        })
        .post("/adhoc-scan", startGemAdhocTenderScan, {
            body: t.Object({
                query: t.Optional(t.String({ minLength: 1, maxLength: 20000 })),
                run_ai_analysis: t.Optional(t.Boolean()),
                queries: t.Optional(
                    t.Array(t.String({ minLength: 1, maxLength: 255 }), {
                        minItems: 1,
                        maxItems: 50,
                    }),
                ),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "Search GeM for each bid number or search text and add the first matching tender (background, not a scan)",
            },
        })
        .post("/:id/file", fileGemTender, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                files: t.Files({ minItems: GEM_TENDER_FILING_MIN_DOCUMENTS }),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: `File a GEM tender with at least ${GEM_TENDER_FILING_MIN_DOCUMENTS} documents (locks it)`,
            },
        })
        .patch("/:id", updateGemTender, {
            params: t.Object({
                id: t.Numeric(),
            }),
            body: t.Object({
                quote: t.Optional(t.String()),
                buyer_phone: t.Optional(t.String({ maxLength: 64 })),
                stage: t.Optional(t.Union([
                    t.Literal(GEM_TENDER_STAGES.READY_TO_START),
                    t.Literal(GEM_TENDER_STAGES.VENDORS_ASSIGNED),
                    t.Literal(GEM_TENDER_STAGES.WAITING_FOR_OEM_DOCS),
                    t.Literal(GEM_TENDER_STAGES.WAITING_FOR_HAMMERBYTE_DOCS),
                    t.Literal(GEM_TENDER_STAGES.WAITING_FOR_GEM),
                    t.Literal(GEM_TENDER_STAGES.QUOTE_REQUESTED),
                    t.Literal(GEM_TENDER_STAGES.QUOTE_READY),
                    t.Literal(GEM_TENDER_STAGES.PREPARING_DOCS),
                    t.Literal(GEM_TENDER_STAGES.DOCUMENTS_READY),
                ])),
                eligibility: t.Optional(t.Union([
                    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.ELIGIBLE),
                    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.PROBABLY_ELIGIBLE),
                    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.IN_SCOPE),
                    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.INELIGIBLE),
                    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE),
                    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.REQUIRES_REVIEW),
                ])),
                comment: t.Optional(t.String({ maxLength: 10000 })),
                priority: t.Optional(t.Union([
                    t.Literal(GEM_TENDER_PRIORITIES.P1),
                    t.Literal(GEM_TENDER_PRIORITIES.P2),
                    t.Literal(GEM_TENDER_PRIORITIES.P3),
                    t.Literal(GEM_TENDER_PRIORITIES.P4),
                    t.Literal(GEM_TENDER_PRIORITIES.P5),
                ])),
                requires_review: t.Optional(t.Boolean()),
                assignee_user_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                assign_to_me: t.Optional(t.Boolean()),
                category_group_id: t.Optional(
                    t.Union([t.Numeric({ minimum: 1 }), t.Null()]),
                ),
                tender_category_id: t.Optional(
                    t.Union([t.Numeric({ minimum: 1 }), t.Null()]),
                ),
                tender_category_ids: t.Optional(
                    t.Array(t.Numeric({ minimum: 1 }), { maxItems: 10 }),
                ),
                is_product: t.Optional(t.Boolean()),
                is_service: t.Optional(t.Boolean()),
                vendor_ids: t.Optional(t.Array(t.Numeric({ minimum: 1 }))),
                locked: t.Optional(t.Boolean()),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "Update a GEM tender",
            },
        });
}
