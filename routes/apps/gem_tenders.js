import { t } from "elysia";
import {
    GEM_TENDER_ELIGIBILITY_CHOICES,
    GEM_TENDER_FILING_MIN_DOCUMENTS,
    GEM_TENDER_STAGES,
} from "../../constants.js";
import {
    bulkAssignGemTenders,
    bulkChangeGemTenderStages,
    bulkSetGemTenderCategory,
    bulkSetGemTenderEligibility,
    bulkSetGemTenderLock,
    listGemTenders,
    searchGemTenderList,
    startGemAdhocTenderScan,
    updateGemTender,
} from "../../services/gem_tenders.js";
import { fileGemTender } from "../../services/gem_tender_documents.js";
import {
    getGemPublicTextsApi,
    updateGemPublicTextsApi,
} from "../../services/gem_public_texts.js";

/** Filed is excluded: it goes through POST /:id/file with documents. */
const gemTenderManualStageLiteral = t.Union([
    t.Literal(GEM_TENDER_STAGES.WAITING_FOR_DOCS),
    t.Literal(GEM_TENDER_STAGES.WAITING_FOR_GEM),
    t.Literal(GEM_TENDER_STAGES.WAITING_FOR_QUOTE),
    t.Literal(GEM_TENDER_STAGES.QUOTE_READY),
    t.Literal(GEM_TENDER_STAGES.PREPARING_DOCS),
    t.Literal(GEM_TENDER_STAGES.DOCUMENTS_READY),
]);

const gemTenderEligibilityLiteral = t.Union([
    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.ELIGIBLE),
    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.INELIGIBLE),
    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE),
    t.Literal(GEM_TENDER_ELIGIBILITY_CHOICES.REQUIRES_REVIEW),
]);

export default function (app) {
    return app
        .get("/", listGemTenders, {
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
        .get("/texts", getGemPublicTextsApi, {
            detail: {
                tags: ["GEM Tenders"],
                summary: "Get editable scope and rules free texts",
            },
        })
        .put("/texts", updateGemPublicTextsApi, {
            body: t.Object({
                scope_text: t.Optional(t.String({ maxLength: 100000 })),
                rules_text: t.Optional(t.String({ maxLength: 100000 })),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "Update scope and/or rules free texts",
            },
        })
        .post("/bulk-change-stage", bulkChangeGemTenderStages, {
            body: t.Object({
                ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
                stage: gemTenderManualStageLiteral,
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
                eligibility: gemTenderEligibilityLiteral,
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
                queries: t.Optional(
                    t.Array(t.String({ minLength: 1, maxLength: 255 }), {
                        minItems: 1,
                        maxItems: 50,
                    }),
                ),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "Free-text All Bids search for one or more queries and store matching tenders",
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
                stage: t.Optional(gemTenderManualStageLiteral),
                eligibility: t.Optional(gemTenderEligibilityLiteral),
                requires_review: t.Optional(t.Boolean()),
                assignee_user_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                assign_to_me: t.Optional(t.Boolean()),
                category_group_id: t.Optional(
                    t.Union([t.Numeric({ minimum: 1 }), t.Null()]),
                ),
                tender_category_id: t.Optional(
                    t.Union([t.Numeric({ minimum: 1 }), t.Null()]),
                ),
                locked: t.Optional(t.Boolean()),
            }),
            detail: {
                tags: ["GEM Tenders"],
                summary: "Update a GEM tender",
            },
        });
}
