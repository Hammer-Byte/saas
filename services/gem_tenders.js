import { logger } from "@hammerbyte/utils";
import {
    AUTHORITIES,
    GEM_TENDER_ELIGIBILITY_CHOICES,
    GEM_TENDER_LOCK_MESSAGES,
    GEM_TENDER_MAX_ASSIGNED_CATEGORIES,
    GEM_TENDER_PRIORITIES,
    GEM_TENDER_PRIORITY_LABELS,
    gemTenderTypeLabel,
    GEM_TENDER_SCAN_TYPES,
    GEM_TENDER_STAGE_LABELS,
    GEM_TENDER_STAGES,
} from "../constants.js";
import { createGemTenderActivity } from "../db/gem_tender_activities.js";
import { createGemTenderComment } from "../db/gem_tender_comments.js";
import { getGemCategoryGroupById } from "../db/gem_category_groups.js";
import {
    claimUnassignedGemTenderById,
    getAllGemTenders,
    getGemTenderById,
    searchGemTenders,
    unlockGemTenderById,
    updateGemTenderById,
} from "../db/gem_tenders.js";
import { getGemTenderCategoryById } from "../db/gem_tender_categories.js";
import {
    createGemTenderScanRun,
    getGemTenderScanRunById,
} from "../db/gem_tender_scan_runs.js";
import { replaceGemTenderAssignedCategories } from "../db/gem_tender_assigned_categories.js";
import {
    getGemVendorIdsMappedToCategories,
    getGemTenderVendorsByTenderId,
    getGemTenderVendorsByTenderIds,
    pruneGemTenderVendorsNotInCategories,
    replaceGemTenderVendors,
} from "../db/gem_vendors.js";
import { getUserById } from "../db/users.js";
import { hasAuthority } from "../libs/app_page.js";
import {
    notifyGemTenderAssigned,
    notifyGemTenderQuoteRequested,
    notifyGemTendersBulkAssigned,
} from "../libs/gem_tender_notify.js";
import { enqueueGemScanJob } from "../libs/gem_scan_runner.js";
import {
    eligibilityFlags,
    eligibilityLabel,
    eligibilityPatch,
    isWorkableEligibilityChoice,
} from "../libs/gem_tender_eligibility.js";
import { assignGemTenderPriorityById } from "../libs/gem_tender_priority.js";
import { getCurrentUser } from "./authentication.js";
import { canAssignGemTenderVendors } from "./gem_vendors.js";

/** Super admin or users with the GEM Tenders page authority. */
export function canUseGemTenders(currentUser) {
    if (!currentUser?.id) {
        return false;
    }
    if (currentUser.super_admin) {
        return true;
    }
    return hasAuthority(currentUser.authorities, AUTHORITIES.USE_PAGE_GEM_TENDERS);
}

async function requireGemTendersUser({ cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized", currentUser: null };
    }
    if (!canUseGemTenders(currentUser)) {
        set.status = 403;
        return { error: "Missing authority", currentUser: null };
    }
    return { error: null, currentUser };
}

async function attachVendorIdsToTenders(tenders) {
    const list = Array.from(tenders || []);
    if (!list.length) {
        return list;
    }
    const links = await getGemTenderVendorsByTenderIds({
        tender_ids: list.map((row) => Number(row.id)).filter((id) => id >= 1),
    });
    const byTender = new Map();
    for (const link of links) {
        const tenderId = Number(link.gem_tender_id);
        if (!byTender.has(tenderId)) {
            byTender.set(tenderId, []);
        }
        byTender.get(tenderId).push(Number(link.vendor_id));
    }
    for (const tender of list) {
        tender.vendor_ids = (byTender.get(Number(tender.id)) || []).filter(
            (id) => id >= 1,
        );
    }
    return list;
}

const STAGE_VALUES = new Set(Object.values(GEM_TENDER_STAGES));

/** Filed is only reachable through the filing endpoint (documents required). */
const MANUAL_STAGE_VALUES = new Set(
    Object.values(GEM_TENDER_STAGES).filter((stage) => stage !== GEM_TENDER_STAGES.FILED),
);

const ELIGIBILITY_CHOICE_VALUES = new Set(Object.values(GEM_TENDER_ELIGIBILITY_CHOICES));
const PRIORITY_VALUES = new Set(Object.values(GEM_TENDER_PRIORITIES));
const REASON_COMMENT_CHOICES = new Set([
    GEM_TENDER_ELIGIBILITY_CHOICES.INELIGIBLE,
    GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE,
]);

function stageLabel(stage) {
    return GEM_TENDER_STAGE_LABELS[stage] || "No stage";
}

function isTenderLocked(tenderOrLocked) {
    if (tenderOrLocked && typeof tenderOrLocked === "object") {
        return !!Number(tenderOrLocked.locked);
    }
    return !!Number(tenderOrLocked);
}

function isTenderEligible(tender) {
    return isWorkableEligibilityChoice(eligibilityChoiceOf(tender));
}

/** Current radio choice from the boolean columns, or null when undecided. */
function eligibilityChoiceOf(tender) {
    if (!tender) return null;
    // Requires review before workable flags so dual-flag rows (pre-migration) read as RR.
    if (Number(tender.requires_review)) {
        return GEM_TENDER_ELIGIBILITY_CHOICES.REQUIRES_REVIEW;
    }
    if (Number(tender.eligible)) return GEM_TENDER_ELIGIBILITY_CHOICES.ELIGIBLE;
    if (Number(tender.probably_eligible)) {
        return GEM_TENDER_ELIGIBILITY_CHOICES.PROBABLY_ELIGIBLE;
    }
    if (Number(tender.in_scope)) return GEM_TENDER_ELIGIBILITY_CHOICES.IN_SCOPE;
    if (Number(tender.ineligible)) return GEM_TENDER_ELIGIBILITY_CHOICES.INELIGIBLE;
    if (Number(tender.out_of_scope)) return GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE;
    return null;
}

/** Lock message + list visibility to restore when a super admin locks an unlocked tender again; null if no reason. */
export function relockStateOf(tender) {
    if (!tender) return null;
    if (tender.stage === GEM_TENDER_STAGES.FILED || Number(tender.filed)) {
        return { lock_message: GEM_TENDER_LOCK_MESSAGES.ALREADY_FILED, hidden: false };
    }
    if (Number(tender.ineligible)) {
        return { lock_message: GEM_TENDER_LOCK_MESSAGES.NOT_ELIGIBLE, hidden: true };
    }
    if (Number(tender.out_of_scope)) {
        return { lock_message: GEM_TENDER_LOCK_MESSAGES.OUT_OF_SCOPE, hidden: true };
    }
    if (Number(tender.missed)) {
        return { lock_message: GEM_TENDER_LOCK_MESSAGES.DEADLINE_MISSED, hidden: true };
    }
    if (Number(tender.unattended)) {
        return { lock_message: GEM_TENDER_LOCK_MESSAGES.DUE_DATE_PASSED, hidden: true };
    }
    return null;
}

/** Stage value from the DB / request, or null when empty or a legacy value. */
export function knownStageOrNull(value) {
    if (value == null || value === "") {
        return null;
    }
    const raw = String(value).trim().toLowerCase();
    return STAGE_VALUES.has(raw) ? raw : null;
}

/**
 * Category / eligibility / stage / quote / docs / comments:
 * - Locked: nobody (must unlock first — even super admin)
 * - No assignee: nobody
 * - With assignee: that assignee or a super admin
 */
export function canOperateAssignedTender({ currentUser, assigneeUserId, locked = false }) {
    if (!currentUser?.id) {
        return false;
    }
    if (locked) {
        return false;
    }
    const assigneeId = assigneeUserId ? Number(assigneeUserId) : null;
    if (!(assigneeId >= 1)) {
        return false;
    }
    if (currentUser.super_admin) {
        return true;
    }
    return assigneeId === Number(currentUser.id);
}

/** Documents and quote additionally require the tender to be eligible. */
export function canWorkOnEligibleTender({ currentUser, tender }) {
    return (
        isTenderEligible(tender) &&
        canOperateAssignedTender({
            currentUser,
            assigneeUserId: tender?.assignee_user_id,
            locked: isTenderLocked(tender),
        })
    );
}

function canAssignOtherUsers(currentUser) {
    return (
        !!currentUser?.super_admin ||
        (currentUser?.authorities || []).includes(AUTHORITIES.ASSIGN_GEM_TENDER_ASSIGNEE)
    );
}

function assigneeLabel(user) {
    if (!user) return "Unassigned";
    return user.full_name || user.email || `User #${user.id}`;
}

function tenderAssigneeDisplayName(tender) {
    if (!tender?.assignee_user_id) return "another user";
    return (
        tender.assignee_full_name ||
        tender.assignee_email ||
        `User #${tender.assignee_user_id}`
    );
}

async function alreadyAssignedConflict({ tenderId, set }) {
    const fresh = (await getGemTenderById({ id: tenderId })) || null;
    const name = tenderAssigneeDisplayName(fresh);
    set.status = 409;
    return {
        error: `Failed to assign. Already assigned to ${name}.`,
        code: "already_assigned",
        gemTender: fresh,
    };
}

function asText(value) {
    return value == null ? "" : String(value);
}

function quotePreview(value) {
    const text = asText(value).trim().replace(/\s+/g, " ");
    if (!text) return "";
    return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}

function bodyHasField(body, key) {
    return !!body && Object.prototype.hasOwnProperty.call(body, key);
}

function asAssigneeId(value) {
    if (value == null || value === "") {
        return null;
    }
    const id = Number(value);
    return id >= 1 ? id : null;
}

function asCategoryId(value) {
    if (value == null || value === "") {
        return null;
    }
    const id = Number(value);
    return id >= 1 ? id : null;
}

function assignedCategoryIdsOf(tender) {
    const ids = [...new Set((tender?.tender_category_ids || []).map(Number).filter((id) => id >= 1))];
    if (ids.length) return ids;
    const primary = asCategoryId(tender?.tender_category_id);
    return primary ? [primary] : [];
}

function parseAssignedCategoryIds(value) {
    if (!Array.isArray(value)) return null;
    const ids = [];
    const seen = new Set();
    for (const item of value) {
        const id = asCategoryId(item);
        if (id == null) return null;
        if (seen.has(id)) continue;
        seen.add(id);
        ids.push(id);
    }
    return ids;
}

function categoryIdsEqual(left, right) {
    const a = [...new Set((left || []).map(Number).filter((id) => id >= 1))].sort((x, y) => x - y);
    const b = [...new Set((right || []).map(Number).filter((id) => id >= 1))].sort((x, y) => x - y);
    return a.length === b.length && a.every((id, index) => id === b[index]);
}

function assignedCategoryNamesOf(tender) {
    const names = (tender?.tender_categories || [])
        .map((row) => String(row?.name || "").trim())
        .filter(Boolean);
    if (names.length) return names.join(", ");
    return tender?.tender_category_name || "None";
}

async function assignedCategoryNamesFromIds(ids) {
    const names = [];
    for (const id of ids || []) {
        const category = await getGemTenderCategoryById({ id });
        names.push(category?.name || `Category #${id}`);
    }
    return names.length ? names.join(", ") : "None";
}

function parseIds(rawIds) {
    return Array.isArray(rawIds)
        ? [...new Set(rawIds.map((id) => Number(id)).filter((id) => id >= 1))]
        : [];
}

function eligibilityActivities({ previousChoice, choice, previousStage, patch }) {
    const activities = [
        `Changed eligibility from ${eligibilityLabel(previousChoice)} to ${eligibilityLabel(choice)}`,
    ];
    if (bodyHasField(patch, "stage") && (patch.stage || null) !== (previousStage || null)) {
        activities.push(
            `Changed stage from ${stageLabel(previousStage)} to ${stageLabel(patch.stage)}`,
        );
    }
    if (patch.locked) {
        activities.push(`Locked tender: ${patch.lock_message}`);
    }
    return activities;
}

export async function logGemTenderActivity({ gem_tender_id, user_id, activity }) {
    return await createGemTenderActivity({
        gem_tender_id,
        user_id,
        activity,
    });
}

export async function logActivities({ gem_tender_id, user_id, activities }) {
    let logged = 0;
    for (const activity of activities) {
        const ok = await logGemTenderActivity({
            gem_tender_id,
            user_id,
            activity,
        });
        if (ok) logged += 1;
    }
    return logged;
}

export async function getGemTenders({ query, cookie, set }) {
    const auth = await requireGemTendersUser({ cookie, set });
    if (auth.error) {
        return { error: auth.error };
    }

    const from = String(query?.from || "");
    const to = String(query?.to || "");
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!datePattern.test(from) || !datePattern.test(to)) {
        set.status = 400;
        return { error: "Valid from and to dates are required (YYYY-MM-DD)" };
    }

    const tenders = await attachVendorIdsToTenders(
        await getAllGemTenders({ from, to }),
    );
    set.status = 200;
    return { tenders };
}

export async function searchGemTenderList({ query, cookie, set }) {
    const auth = await requireGemTendersUser({ cookie, set });
    if (auth.error) {
        return { error: auth.error };
    }

    const tenders = await attachVendorIdsToTenders(
        await searchGemTenders({ search: query?.q }),
    );
    set.status = 200;
    return { tenders };
}

export async function updateGemTender({ params, body, cookie, set }) {
    const auth = await requireGemTendersUser({ cookie, set });
    if (auth.error) {
        return { error: auth.error };
    }
    const currentUser = auth.currentUser;

    const gemTender = await getGemTenderById({ id: params.id });
    if (!gemTender) {
        set.status = 404;
        return { error: "Tender not found" };
    }

    const previousQuote = asText(gemTender.quote);
    const previousStage = knownStageOrNull(gemTender.stage);
    const previousAssigneeUserId = asAssigneeId(gemTender.assignee_user_id);
    const previousCategoryGroupId = asCategoryId(gemTender.category_group_id);
    const previousLocked = isTenderLocked(gemTender);
    const previousChoice = eligibilityChoiceOf(gemTender);

    // Unlock is lock-only: never rewrites stage / assignee / category / flags.
    if (body?.locked === false && previousLocked) {
        if (!currentUser.super_admin) {
            set.status = 403;
            return { error: "Only a super admin can unlock a tender" };
        }
        try {
            await unlockGemTenderById({ id: gemTender.id });
        } catch (error) {
            set.status = 500;
            return { error: "Failed to unlock tender" };
        }
        await logActivities({
            gem_tender_id: gemTender.id,
            user_id: currentUser.id,
            activities: ["Unlocked tender"],
        });
        set.status = 200;
        return {
            message: "Tender unlocked",
            gemTender: await getGemTenderById({ id: gemTender.id }),
        };
    }

    if (body?.locked === true) {
        if (!currentUser.super_admin) {
            set.status = 403;
            return { error: "Only a super admin can lock a tender" };
        }
        if (previousLocked) {
            set.status = 400;
            return { error: "Tender is already locked" };
        }
        const relock = relockStateOf(gemTender);
        if (!relock) {
            set.status = 400;
            return {
                error: "This tender has no lock reason (not filed, not eligible, out of scope, missed or unattended)",
            };
        }
        try {
            await updateGemTenderById({ id: gemTender.id, locked: true, ...relock });
        } catch (error) {
            set.status = 500;
            return { error: "Failed to lock tender" };
        }
        await logActivities({
            gem_tender_id: gemTender.id,
            user_id: currentUser.id,
            activities: [`Locked tender again: ${relock.lock_message}`],
        });
        set.status = 200;
        return {
            message: "Tender locked",
            gemTender: await getGemTenderById({ id: gemTender.id }),
        };
    }

    const assigneeProvided =
        body?.assign_to_me === true || bodyHasField(body, "assignee_user_id");
    const vendorsProvided = bodyHasField(body, "vendor_ids");
    const touchingWork =
        bodyHasField(body, "category_group_id") ||
        bodyHasField(body, "tender_category_id") ||
        bodyHasField(body, "tender_category_ids") ||
        bodyHasField(body, "eligibility") ||
        bodyHasField(body, "requires_review") ||
        bodyHasField(body, "stage") ||
        bodyHasField(body, "quote") ||
        bodyHasField(body, "buyer_phone") ||
        bodyHasField(body, "priority") ||
        bodyHasField(body, "is_product") ||
        bodyHasField(body, "is_service");

    if (previousLocked && (assigneeProvided || touchingWork || vendorsProvided)) {
        set.status = 403;
        return { error: "Unlock this tender before making changes" };
    }

    // Category / eligibility / requires review / stage / quote: existing assignee or super admin only.
    if (touchingWork) {
        if (!(previousAssigneeUserId >= 1)) {
            set.status = 400;
            return { error: "Assign someone before working on this tender" };
        }
        if (
            !canOperateAssignedTender({
                currentUser,
                assigneeUserId: previousAssigneeUserId,
                locked: previousLocked,
            })
        ) {
            set.status = 403;
            return { error: "Only the assignee or a super admin can change this tender" };
        }
    }

    // ---- Assignee ----
    let nextAssigneeUserId = previousAssigneeUserId;
    if (body?.assign_to_me === true) {
        if (
            previousAssigneeUserId != null &&
            previousAssigneeUserId !== Number(currentUser.id)
        ) {
            return alreadyAssignedConflict({ tenderId: gemTender.id, set });
        }
        nextAssigneeUserId = Number(currentUser.id);
    } else if (bodyHasField(body, "assignee_user_id")) {
        if (body.assignee_user_id == null || body.assignee_user_id === "") {
            nextAssigneeUserId = null;
        } else {
            nextAssigneeUserId = asAssigneeId(body.assignee_user_id);
            if (nextAssigneeUserId == null) {
                set.status = 400;
                return { error: "Invalid assignee" };
            }
        }
    }
    const assigneeChanging = nextAssigneeUserId !== previousAssigneeUserId;
    const assignToMeClaim =
        body?.assign_to_me === true &&
        previousAssigneeUserId == null &&
        nextAssigneeUserId === Number(currentUser.id);

    let nextAssignee = null;
    if (assigneeChanging) {
        const assigningSelf = nextAssigneeUserId === Number(currentUser.id);
        const currentlyUnassigned = previousAssigneeUserId == null;
        if (!canAssignOtherUsers(currentUser) && !(assigningSelf && currentlyUnassigned)) {
            set.status = 403;
            return {
                error: currentlyUnassigned
                    ? "Missing authority to assign other users"
                    : "Only a super admin or users with assign authority can change an existing assignee",
            };
        }
        if (nextAssigneeUserId != null) {
            nextAssignee = await getUserById({ id: nextAssigneeUserId });
            if (!nextAssignee) {
                set.status = 400;
                return { error: "Assignee not found" };
            }
        }
    }

    // ---- Category ----
    let nextCategoryGroupId = previousCategoryGroupId;
    if (bodyHasField(body, "category_group_id")) {
        nextCategoryGroupId = asCategoryId(body.category_group_id);
        if (body.category_group_id != null && body.category_group_id !== "" && nextCategoryGroupId == null) {
            set.status = 400;
            return { error: "Invalid category group" };
        }
        if (nextCategoryGroupId != null && !(await getGemCategoryGroupById({ id: nextCategoryGroupId }))) {
            set.status = 400;
            return { error: "Category group not found" };
        }
    }
    const categoryGroupChanging = nextCategoryGroupId !== previousCategoryGroupId;

    const previousTenderCategoryIds = assignedCategoryIdsOf(gemTender);
    let nextTenderCategoryIds = previousTenderCategoryIds;
    if (bodyHasField(body, "tender_category_ids") || bodyHasField(body, "tender_category_id")) {
        let parsed;
        if (bodyHasField(body, "tender_category_ids")) {
            parsed = parseAssignedCategoryIds(body.tender_category_ids);
        } else if (body.tender_category_id == null || body.tender_category_id === "") {
            parsed = [];
        } else {
            const categoryId = asCategoryId(body.tender_category_id);
            parsed = categoryId ? [categoryId] : null;
        }
        if (parsed == null) {
            set.status = 400;
            return { error: "Invalid category" };
        }
        if (parsed.length > GEM_TENDER_MAX_ASSIGNED_CATEGORIES) {
            set.status = 400;
            return { error: `Select at most ${GEM_TENDER_MAX_ASSIGNED_CATEGORIES} categories` };
        }
        for (const categoryId of parsed) {
            if (!(await getGemTenderCategoryById({ id: categoryId }))) {
                set.status = 400;
                return { error: "Category not found" };
            }
        }
        nextTenderCategoryIds = parsed;
    }
    const nextTenderCategoryId = nextTenderCategoryIds[0] || null;
    const tenderCategoryChanging = !categoryIdsEqual(
        previousTenderCategoryIds,
        nextTenderCategoryIds,
    );
    const previousIsProduct = !!Number(gemTender.is_product) || gemTender.is_product === true;
    const previousIsService = !!Number(gemTender.is_service) || gemTender.is_service === true;
    let nextIsProduct = previousIsProduct;
    let nextIsService = previousIsService;
    if (bodyHasField(body, "is_product")) nextIsProduct = !!body.is_product;
    if (bodyHasField(body, "is_service")) nextIsService = !!body.is_service;

    // ---- Eligibility ----
    let nextChoice = previousChoice;
    if (bodyHasField(body, "eligibility")) {
        const requested = String(body.eligibility || "").trim();
        if (!ELIGIBILITY_CHOICE_VALUES.has(requested)) {
            set.status = 400;
            return { error: "Invalid eligibility" };
        }
        if (previousStage === GEM_TENDER_STAGES.FILED) {
            set.status = 400;
            return { error: "Eligibility cannot change after the tender is filed" };
        }
        nextChoice = requested;
    }
    const eligibilityChanging = nextChoice !== previousChoice;
    const nextEligible = isWorkableEligibilityChoice(nextChoice);
    const reasonComment = asText(body?.comment).trim();
    if (eligibilityChanging && REASON_COMMENT_CHOICES.has(nextChoice) && !reasonComment) {
        set.status = 400;
        return {
            error:
                nextChoice === GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE
                    ? "A comment is required when marking out of scope"
                    : "A comment is required when marking not eligible",
        };
    }

    // ---- Priority ----
    const previousPriority = String(gemTender.priority || GEM_TENDER_PRIORITIES.P5).toLowerCase();
    let nextPriority = previousPriority;
    if (bodyHasField(body, "priority")) {
        const requested = String(body.priority || "").trim().toLowerCase();
        if (!PRIORITY_VALUES.has(requested)) {
            set.status = 400;
            return { error: "Invalid priority" };
        }
        nextPriority = requested;
    }
    const priorityChanging = nextPriority !== previousPriority;

    // ---- Stage ----
    const patch = { id: gemTender.id };
    const activities = [];

    if (eligibilityChanging) {
        const choicePatch = eligibilityPatch({ choice: nextChoice });
        Object.assign(patch, choicePatch);
        activities.push(
            ...eligibilityActivities({
                previousChoice,
                choice: nextChoice,
                previousStage,
                patch: choicePatch,
            }),
        );
    }

    if (priorityChanging) {
        patch.priority = nextPriority;
        patch.priority_manual = 1;
        activities.push(
            `Changed priority from ${GEM_TENDER_PRIORITY_LABELS[previousPriority] || previousPriority.toUpperCase()} to ${GEM_TENDER_PRIORITY_LABELS[nextPriority] || nextPriority.toUpperCase()}`,
        );
    }

    const eligibilityResetOnUnassign =
        assigneeChanging &&
        nextAssigneeUserId == null &&
        previousStage !== GEM_TENDER_STAGES.FILED &&
        !!previousChoice;

    let nextStage = bodyHasField(patch, "stage") ? patch.stage : previousStage;
    if (bodyHasField(body, "stage")) {
        const requestedStage = knownStageOrNull(body.stage);
        if (!requestedStage) {
            set.status = 400;
            return { error: "Invalid stage" };
        }
        if (requestedStage === GEM_TENDER_STAGES.FILED) {
            set.status = 400;
            return { error: "Filing requires documents. Use the Filed option to upload them." };
        }
        if (!nextEligible) {
            set.status = 400;
            return { error: "Mark the tender eligible before changing stage" };
        }
        if (previousStage === GEM_TENDER_STAGES.FILED) {
            set.status = 400;
            return { error: "Stage cannot change after the tender is filed" };
        }
        if (requestedStage !== nextStage) {
            activities.push(
                `Changed stage from ${stageLabel(nextStage)} to ${stageLabel(requestedStage)}`,
            );
            nextStage = requestedStage;
            patch.stage = requestedStage;
        }
    }

    // ---- Quote ----
    const quoteProvided = bodyHasField(body, "quote");
    const nextQuote = quoteProvided ? asText(body.quote) : previousQuote;
    const quoteChanging = nextQuote !== previousQuote;
    if (quoteChanging) {
        if (!nextEligible) {
            set.status = 400;
            return { error: "Mark the tender eligible before adding a quote" };
        }
        patch.quote = nextQuote;
        const previousPreview = quotePreview(previousQuote);
        const nextPreview = quotePreview(nextQuote);
        if (!previousPreview && nextPreview) {
            activities.push(`Added quote: "${nextPreview}"`);
        } else if (previousPreview && !nextPreview) {
            activities.push(`Cleared quote (was: "${previousPreview}")`);
        } else {
            activities.push(`Updated quote to: "${nextPreview}"`);
        }
    }

    // ---- Buyer phone ----
    const previousBuyerPhone = asText(gemTender.buyer_phone).trim();
    const buyerPhoneProvided = bodyHasField(body, "buyer_phone");
    const nextBuyerPhone = buyerPhoneProvided
        ? asText(body.buyer_phone).trim().slice(0, 64)
        : previousBuyerPhone;
    if (buyerPhoneProvided && nextBuyerPhone !== previousBuyerPhone) {
        patch.buyer_phone = nextBuyerPhone || null;
        if (!previousBuyerPhone && nextBuyerPhone) {
            activities.push(`Set buyer phone: "${nextBuyerPhone}"`);
        } else if (previousBuyerPhone && !nextBuyerPhone) {
            activities.push(`Cleared buyer phone (was: "${previousBuyerPhone}")`);
        } else {
            activities.push(
                `Updated buyer phone from "${previousBuyerPhone}" to "${nextBuyerPhone}"`,
            );
        }
    }

    if (categoryGroupChanging) {
        patch.category_group_id = nextCategoryGroupId;
        const previousGroup = previousCategoryGroupId
            ? await getGemCategoryGroupById({ id: previousCategoryGroupId })
            : null;
        const nextGroup = nextCategoryGroupId
            ? await getGemCategoryGroupById({ id: nextCategoryGroupId })
            : null;
        activities.push(
            `Changed category group from ${previousGroup?.name || "None"} to ${nextGroup?.name || "None"}`,
        );
    }

    if (tenderCategoryChanging) {
        patch.tender_category_id = nextTenderCategoryId;
        activities.push(
            `Changed category from ${assignedCategoryNamesOf(gemTender)} to ${await assignedCategoryNamesFromIds(nextTenderCategoryIds)}`,
        );
    }

    const tenderTypeChanging =
        nextIsProduct !== previousIsProduct || nextIsService !== previousIsService;
    if (tenderTypeChanging) {
        patch.is_product = nextIsProduct;
        patch.is_service = nextIsService;
        activities.push(
            `Changed tender type from ${gemTenderTypeLabel({ is_product: previousIsProduct, is_service: previousIsService }) || "None"} to ${gemTenderTypeLabel({ is_product: nextIsProduct, is_service: nextIsService }) || "None"}`,
        );
    }

    if (assigneeChanging) {
        const previousAssignee = previousAssigneeUserId
            ? await getUserById({ id: previousAssigneeUserId })
            : null;
        if (body.assign_to_me === true && nextAssigneeUserId === Number(currentUser.id)) {
            activities.push(
                previousAssigneeUserId
                    ? `Assigned tender to self (was ${assigneeLabel(previousAssignee)})`
                    : "Assigned tender to self",
            );
        } else {
            activities.push(
                `Changed assignee from ${assigneeLabel(previousAssignee)} to ${assigneeLabel(nextAssignee)}`,
            );
        }

        // Unassigning resets the work done so far (a filed tender keeps its record).
        if (nextAssigneeUserId == null && previousStage !== GEM_TENDER_STAGES.FILED) {
            if (previousStage) {
                patch.stage = null;
                activities.push(`Changed stage from ${stageLabel(previousStage)} to No stage`);
            }
            if (previousChoice) {
                Object.assign(patch, eligibilityFlags(null));
                activities.push(
                    `Changed eligibility from ${eligibilityLabel(previousChoice)} to Not decided`,
                );
            }
        }
    }

    if (assignToMeClaim) {
        const claimed = await claimUnassignedGemTenderById({
            id: gemTender.id,
            assignee_user_id: nextAssigneeUserId,
        });
        if (!claimed) {
            return alreadyAssignedConflict({ tenderId: gemTender.id, set });
        }
    } else if (assigneeChanging) {
        patch.assignee_user_id = nextAssigneeUserId;
    }

    // ---- Vendors (validate before patch; write after) ----
    let nextVendorIds = null;
    let previousVendorLinks = [];
    if (vendorsProvided) {
        if (!canAssignGemTenderVendors(currentUser)) {
            set.status = 403;
            return {
                error: "Only a super admin or users with assign GEM tender vendor authority can set vendors",
            };
        }
        if (!nextEligible) {
            set.status = 400;
            return { error: "Vendors can only be set when the tender is eligible" };
        }
        if (!nextTenderCategoryIds.length) {
            set.status = 400;
            return { error: "Set a category before choosing vendors" };
        }

        nextVendorIds = Array.isArray(body.vendor_ids)
            ? [...new Set(body.vendor_ids.map(Number).filter((id) => id >= 1))]
            : [];
        if (nextVendorIds.length) {
            const allowedIds = await getGemVendorIdsMappedToCategories({
                vendor_ids: nextVendorIds,
                tender_category_ids: nextTenderCategoryIds,
            });
            const allowedSet = new Set(allowedIds);
            if (nextVendorIds.some((id) => !allowedSet.has(id))) {
                set.status = 400;
                return {
                    error: "One or more vendors are not mapped to this tender category",
                };
            }
        }
        previousVendorLinks = await getGemTenderVendorsByTenderId({
            gem_tender_id: gemTender.id,
        });
    }

    if (Object.keys(patch).length > 1) {
        try {
            await updateGemTenderById(patch);
        } catch (error) {
            set.status = 500;
            return { error: "Failed to update tender" };
        }
    }

    if (vendorsProvided) {
        const previousIds = previousVendorLinks
            .map((row) => Number(row.vendor_id))
            .filter((id) => id >= 1)
            .sort((a, b) => a - b);
        const sortedNext = [...nextVendorIds].sort((a, b) => a - b);
        const vendorsChanging =
            previousIds.length !== sortedNext.length ||
            previousIds.some((id, index) => id !== sortedNext[index]);

        if (vendorsChanging) {
            await replaceGemTenderVendors({
                gem_tender_id: gemTender.id,
                vendor_ids: nextVendorIds,
            });
            const previousNames = previousVendorLinks
                .map((row) => row.vendor_name)
                .filter(Boolean)
                .join(", ");
            const nextLinks = await getGemTenderVendorsByTenderId({
                gem_tender_id: gemTender.id,
            });
            const nextNames = nextLinks
                .map((row) => row.vendor_name)
                .filter(Boolean)
                .join(", ");
            activities.push(
                `Changed vendors from ${previousNames || "None"} to ${nextNames || "None"}`,
            );
        }
    } else if (tenderCategoryChanging) {
        await pruneGemTenderVendorsNotInCategories({
            gem_tender_id: gemTender.id,
            tender_category_ids: nextTenderCategoryIds,
        });
    }

    if (tenderCategoryChanging) {
        await replaceGemTenderAssignedCategories({
            gem_tender_id: gemTender.id,
            categories: nextTenderCategoryIds.map((categoryId, index) => ({
                tender_category_id: categoryId,
                rank_order: index + 1,
            })),
        });
    }

    if (eligibilityChanging && REASON_COMMENT_CHOICES.has(nextChoice) && reasonComment) {
        const commentId = await createGemTenderComment({
            gem_tender_id: gemTender.id,
            user_id: currentUser.id,
            comment: reasonComment,
            kind: nextChoice,
        });
        if (commentId) {
            activities.push(`Added comment: "${quotePreview(reasonComment)}"`);
        }
    }

    if (activities.length) {
        await logActivities({
            gem_tender_id: gemTender.id,
            user_id: currentUser.id,
            activities,
        });
    }

    if (eligibilityChanging || eligibilityResetOnUnassign) {
        try {
            await assignGemTenderPriorityById({ id: gemTender.id });
        } catch (error) {
            logger.error(`assignGemTenderPriorityById #${gemTender.id}: ${error}`);
        }
    }

    const updatedGemTender = await getGemTenderById({ id: gemTender.id });

    if (assigneeChanging && nextAssignee) {
        await notifyGemTenderAssigned({
            tender: updatedGemTender,
            assigneeUser: nextAssignee,
            assignedByUser: currentUser,
        });
    }

    if (
        previousStage !== GEM_TENDER_STAGES.QUOTE_REQUESTED &&
        nextStage === GEM_TENDER_STAGES.QUOTE_REQUESTED
    ) {
        await notifyGemTenderQuoteRequested({
            tender: updatedGemTender,
            requestedByUser: currentUser,
            assigneeUser: previousAssigneeUserId
                ? await getUserById({ id: previousAssigneeUserId })
                : null,
        });
    }

    set.status = 200;
    return { message: "Tender updated", gemTender: updatedGemTender };
}

/** Super admins and mass-change users can bulk-work any assigned tender; others only their own. */
function canBulkManageAnyTender(currentUser) {
    return (
        !!currentUser?.super_admin ||
        hasAuthority(currentUser?.authorities, AUTHORITIES.MARK_GEM_TENDER_MASS_STAGE_CHANGE)
    );
}

/** Reason the user cannot do assignee-gated work on this tender in bulk, or null. */
function bulkWorkBlocker(currentUser, tender) {
    if (isTenderLocked(tender)) return "Locked — unlock it first";
    const assigneeId = asAssigneeId(tender.assignee_user_id);
    if (!(assigneeId >= 1)) return "No assignee — assign someone first";
    if (!canBulkManageAnyTender(currentUser) && assigneeId !== Number(currentUser.id)) {
        return "Assigned to someone else";
    }
    return null;
}

/** Auth + comment + ids shared by every bulk endpoint; `response` is set when the request must stop. */
async function startBulk({ body, cookie, set }) {
    const auth = await requireGemTendersUser({ cookie, set });
    if (auth.error) {
        return { response: { error: auth.error } };
    }
    const currentUser = auth.currentUser;
    const comment = asText(body?.comment).trim();
    if (!comment) {
        set.status = 400;
        return { response: { error: "Comment is required" } };
    }
    const ids = parseIds(body?.ids);
    if (!ids.length) {
        set.status = 400;
        return { response: { error: "Select at least one tender" } };
    }
    return { currentUser, comment, ids };
}

/**
 * Runs `handle` per tender. It returns { skip }, { error } or { activities, after? } once it has saved its change;
 * the comment and activity log are then written here.
 */
async function runBulk({ ids, currentUser, comment, commentKind = null, verb, set, handle }) {
    let successCount = 0;
    let skippedCount = 0;
    const failures = [];

    for (const id of ids) {
        const gemTender = await getGemTenderById({ id });
        if (!gemTender) {
            failures.push({ id, error: "Tender not found" });
            continue;
        }
        const fail = (error) => failures.push({ id, tender_id: gemTender.tender_id, error });

        let outcome;
        try {
            outcome = await handle(gemTender);
        } catch (error) {
            logger.error(`runBulk(${verb}) #${id}: ${error}`);
            fail("Failed to save the change");
            continue;
        }
        if (outcome?.skip) {
            skippedCount += 1;
            continue;
        }
        if (outcome?.error) {
            fail(outcome.error);
            continue;
        }

        const commentId = await createGemTenderComment({
            gem_tender_id: gemTender.id,
            user_id: currentUser.id,
            comment,
            kind: commentKind || outcome?.commentKind || null,
        });
        await logActivities({
            gem_tender_id: gemTender.id,
            user_id: currentUser.id,
            activities: [
                ...(outcome?.activities || []),
                ...(commentId ? [`Added comment: "${quotePreview(comment)}"`] : []),
            ],
        });
        if (outcome?.after) {
            await outcome.after();
        }
        successCount += 1;
    }

    const failedCount = failures.length;
    set.status = failedCount && !successCount ? 400 : 200;
    return {
        message:
            `${verb} ${successCount}` +
            (skippedCount ? `, skipped ${skippedCount} (already set)` : "") +
            (failedCount ? `, could not change ${failedCount}` : ""),
        successCount,
        skippedCount,
        failedCount,
        failures,
    };
}

export async function bulkChangeGemTenderStages({ body, cookie, set }) {
    const start = await startBulk({ body, cookie, set });
    if (start.response) return start.response;
    const { currentUser, comment, ids } = start;

    const nextStage = knownStageOrNull(body?.stage);
    if (!nextStage || !MANUAL_STAGE_VALUES.has(nextStage)) {
        set.status = 400;
        return { error: "Invalid stage (Filed needs documents and must be done per tender)" };
    }

    return await runBulk({
        ids,
        currentUser,
        comment,
        verb: "Changed stage on",
        set,
        handle: async (gemTender) => {
            const previousStage = knownStageOrNull(gemTender.stage);
            if (previousStage === nextStage) return { skip: true };
            const blocker = bulkWorkBlocker(currentUser, gemTender);
            if (blocker) return { error: blocker };
            if (previousStage === GEM_TENDER_STAGES.FILED) return { error: "Already filed" };
            if (!isTenderEligible(gemTender)) return { error: "Not marked eligible" };

            await updateGemTenderById({ id: gemTender.id, stage: nextStage });
            return {
                activities: [
                    `Changed stage from ${stageLabel(previousStage)} to ${stageLabel(nextStage)}`,
                ],
                after:
                    nextStage === GEM_TENDER_STAGES.QUOTE_REQUESTED
                        ? async () =>
                              notifyGemTenderQuoteRequested({
                                  tender: (await getGemTenderById({ id: gemTender.id })) || gemTender,
                                  requestedByUser: currentUser,
                                  assigneeUser: await getUserById({
                                      id: Number(gemTender.assignee_user_id),
                                  }),
                              })
                        : null,
            };
        },
    });
}

/**
 * An AI analysis + action needs an assignee (stage and eligibility can't be set without one). Tenders a scan or
 * "Add tenders" creates are already assigned to the user who ran it, so this normally just checks that. An older
 * unassigned tender is assigned to `currentUser`; one assigned to somebody else is refused unless they manage all.
 * Returns { ok, claimed, message }.
 */
export async function claimGemTenderForAiAction({
    gemTender,
    currentUser,
    unlockScannerFlags = false,
}) {
    if (isTenderLocked(gemTender)) {
        // The scan locks + hides a new tender with no in-scope phrase (out of scope, no assignee). When the user
        // explicitly asked for AI action on it, open it up; the AI decision locks it again if it is negative.
        const scannerFlagged =
            unlockScannerFlags &&
            !(asAssigneeId(gemTender.assignee_user_id) >= 1) &&
            Number(gemTender.out_of_scope) &&
            !Number(gemTender.missed) &&
            !Number(gemTender.unattended);
        if (!scannerFlagged) return { ok: false, message: "The tender is locked" };
        await unlockGemTenderById({ id: gemTender.id });
    }
    const assigneeId = asAssigneeId(gemTender.assignee_user_id);
    if (assigneeId >= 1) {
        if (!canBulkManageAnyTender(currentUser) && assigneeId !== Number(currentUser.id)) {
            return { ok: false, message: "It is assigned to someone else" };
        }
        return { ok: true, claimed: false };
    }
    const claimed = await claimUnassignedGemTenderById({
        id: gemTender.id,
        assignee_user_id: currentUser.id,
    });
    if (!claimed) return { ok: false, message: "It was just taken by someone else" };
    await logGemTenderActivity({
        gem_tender_id: gemTender.id,
        user_id: currentUser.id,
        activity: "Assigned to themselves (AI analysis and action)",
    });
    return { ok: true, claimed: true };
}

/**
 * Applies an AI-decided eligibility choice to one tender on behalf of `currentUser`. The tender must have an
 * assignee (see claimGemTenderForAiAction): an unassigned tender is assigned to that user first.
 * Returns { applied, message }; never throws for a refusal.
 */
export async function applyGemTenderAiAction({ gemTender, choice, comment, currentUser }) {
    if (!choice || !ELIGIBILITY_CHOICE_VALUES.has(choice)) {
        return { applied: false, message: "The AI made no decision to apply" };
    }
    const previousChoice = eligibilityChoiceOf(gemTender);
    const choicePatch = eligibilityPatch({ choice });
    // Same choice and same lock state: nothing to change. (A scanner-flagged tender that was just unlocked
    // has the same choice but a different lock state, so it is re-applied and locked again.)
    if (previousChoice === choice && isTenderLocked(gemTender) === !!choicePatch.locked) {
        return { applied: false, already: true, message: `Already marked ${eligibilityLabel(choice).toLowerCase()}` };
    }
    const previousStage = knownStageOrNull(gemTender.stage);
    if (previousStage === GEM_TENDER_STAGES.FILED) {
        return { applied: false, message: "The tender is already filed, so the decision was not applied" };
    }
    const claim = await claimGemTenderForAiAction({ gemTender, currentUser });
    if (!claim.ok) {
        return { applied: false, message: `${claim.message}, so the decision was not applied` };
    }
    const activities = [];

    await updateGemTenderById({ id: gemTender.id, ...choicePatch });
    try {
        await assignGemTenderPriorityById({ id: gemTender.id });
    } catch (error) {
        logger.error(`assignGemTenderPriorityById #${gemTender.id}: ${error}`);
    }
    if (previousChoice !== choice) {
        activities.push(
            ...eligibilityActivities({ previousChoice, choice, previousStage, patch: choicePatch }),
        );
    }
    const reason = String(comment || "").trim();
    if (reason && REASON_COMMENT_CHOICES.has(choice) && previousChoice !== choice) {
        const commentId = await createGemTenderComment({
            gem_tender_id: gemTender.id,
            user_id: currentUser.id,
            comment: `AI analysis: ${reason}`,
            kind: choice,
        });
        if (commentId) activities.push(`Added comment: "${quotePreview(reason)}"`);
    }
    await logActivities({
        gem_tender_id: gemTender.id,
        user_id: currentUser.id,
        activities,
    });
    return { applied: true, message: `Marked ${eligibilityLabel(choice).toLowerCase()}` };
}

/** Bulk Eligible / Not eligible / Out of scope; the negative choices lock and hide the tender. */
export async function bulkSetGemTenderEligibility({ body, cookie, set }) {
    const start = await startBulk({ body, cookie, set });
    if (start.response) return start.response;
    const { currentUser, comment, ids } = start;

    const choice = String(body?.eligibility || "").trim();
    if (!ELIGIBILITY_CHOICE_VALUES.has(choice)) {
        set.status = 400;
        return { error: "Invalid eligibility" };
    }

    return await runBulk({
        ids,
        currentUser,
        comment,
        commentKind: REASON_COMMENT_CHOICES.has(choice) ? choice : null,
        verb: `Marked ${eligibilityLabel(choice).toLowerCase()}:`,
        set,
        handle: async (gemTender) => {
            const previousChoice = eligibilityChoiceOf(gemTender);
            if (previousChoice === choice) return { skip: true };
            const blocker = bulkWorkBlocker(currentUser, gemTender);
            if (blocker) return { error: blocker };
            const previousStage = knownStageOrNull(gemTender.stage);
            if (previousStage === GEM_TENDER_STAGES.FILED) return { error: "Already filed" };

            const choicePatch = eligibilityPatch({ choice });
            await updateGemTenderById({ id: gemTender.id, ...choicePatch });
            try {
                await assignGemTenderPriorityById({ id: gemTender.id });
            } catch (error) {
                logger.error(`assignGemTenderPriorityById #${gemTender.id}: ${error}`);
            }
            return {
                activities: eligibilityActivities({
                    previousChoice,
                    choice,
                    previousStage,
                    patch: choicePatch,
                }),
            };
        },
    });
}

export async function bulkSetGemTenderCategory({ body, cookie, set }) {
    const start = await startBulk({ body, cookie, set });
    if (start.response) return start.response;
    const { currentUser, comment, ids } = start;

    const nextCategoryId = asCategoryId(body?.tender_category_id);
    const nextCategory = nextCategoryId
        ? await getGemTenderCategoryById({ id: nextCategoryId })
        : null;
    if (nextCategoryId && !nextCategory) {
        set.status = 400;
        return { error: "Category not found" };
    }

    return await runBulk({
        ids,
        currentUser,
        comment,
        verb: "Changed category on",
        set,
        handle: async (gemTender) => {
            const previousIds = assignedCategoryIdsOf(gemTender);
            const nextIds = nextCategoryId ? [nextCategoryId] : [];
            if (categoryIdsEqual(previousIds, nextIds)) return { skip: true };
            const blocker = bulkWorkBlocker(currentUser, gemTender);
            if (blocker) return { error: blocker };

            const patch = { id: gemTender.id, tender_category_id: nextCategoryId };
            const activities = [
                `Changed category from ${assignedCategoryNamesOf(gemTender)} to ${nextCategory?.name || "None"}`,
            ];
            await updateGemTenderById(patch);
            await replaceGemTenderAssignedCategories({
                gem_tender_id: gemTender.id,
                categories: nextIds.map((categoryId, index) => ({
                    tender_category_id: categoryId,
                    rank_order: index + 1,
                })),
            });
            await pruneGemTenderVendorsNotInCategories({
                gem_tender_id: gemTender.id,
                tender_category_ids: nextIds,
            });
            return { activities };
        },
    });
}

/** Assign to me, assign to someone (assign authority), or unassign (assign authority; resets unfiled work). */
export async function bulkAssignGemTenders({ body, cookie, set }) {
    const start = await startBulk({ body, cookie, set });
    if (start.response) return start.response;
    const { currentUser, comment, ids } = start;

    const assignToMe = body?.assign_to_me === true;
    const unassign = !assignToMe && body?.assignee_user_id === null;
    const nextAssigneeUserId = assignToMe
        ? Number(currentUser.id)
        : asAssigneeId(body?.assignee_user_id);
    if (!unassign && !(nextAssigneeUserId >= 1)) {
        set.status = 400;
        return { error: "Assignee is required" };
    }

    const canAssignOthers = canAssignOtherUsers(currentUser);
    if (!canAssignOthers && (unassign || nextAssigneeUserId !== Number(currentUser.id))) {
        set.status = 403;
        return { error: "Missing authority to assign other users" };
    }

    const assigneeUser = unassign ? null : await getUserById({ id: nextAssigneeUserId });
    if (!unassign && !assigneeUser) {
        set.status = 400;
        return { error: "Assignee not found" };
    }

    const assignedTenders = [];
    const result = await runBulk({
        ids,
        currentUser,
        comment,
        verb: unassign ? "Unassigned" : "Assigned",
        set,
        handle: async (gemTender) => {
            const previousAssigneeUserId = asAssigneeId(gemTender.assignee_user_id);
            if (previousAssigneeUserId === (unassign ? null : nextAssigneeUserId)) return { skip: true };
            if (isTenderLocked(gemTender)) return { error: "Locked — unlock it first" };
            if (previousAssigneeUserId != null && (assignToMe || !canAssignOthers)) {
                return { error: `Already assigned to ${tenderAssigneeDisplayName(gemTender)}` };
            }

            const previousAssigneeName = previousAssigneeUserId
                ? tenderAssigneeDisplayName(gemTender)
                : "Unassigned";

            if (unassign) {
                const previousStage = knownStageOrNull(gemTender.stage);
                const previousChoice = eligibilityChoiceOf(gemTender);
                const patch = { id: gemTender.id, assignee_user_id: null };
                const activities = [`Changed assignee from ${previousAssigneeName} to Unassigned`];
                if (previousStage !== GEM_TENDER_STAGES.FILED) {
                    if (previousStage) {
                        patch.stage = null;
                        activities.push(`Changed stage from ${stageLabel(previousStage)} to No stage`);
                    }
                    if (previousChoice) {
                        Object.assign(patch, eligibilityFlags(null));
                        activities.push(
                            `Changed eligibility from ${eligibilityLabel(previousChoice)} to Not decided`,
                        );
                    }
                }
                await updateGemTenderById(patch);
                if (previousChoice && previousStage !== GEM_TENDER_STAGES.FILED) {
                    try {
                        await assignGemTenderPriorityById({ id: gemTender.id });
                    } catch (error) {
                        logger.error(`assignGemTenderPriorityById #${gemTender.id}: ${error}`);
                    }
                }
                return { activities };
            }

            if (previousAssigneeUserId == null) {
                const claimed = await claimUnassignedGemTenderById({
                    id: gemTender.id,
                    assignee_user_id: nextAssigneeUserId,
                });
                if (!claimed) return { error: "Already assigned to someone else" };
            } else {
                await updateGemTenderById({ id: gemTender.id, assignee_user_id: nextAssigneeUserId });
            }
            return {
                activities: [
                    assignToMe
                        ? "Assigned tender to self"
                        : `Changed assignee from ${previousAssigneeName} to ${assigneeLabel(assigneeUser)}`,
                ],
                after: async () => {
                    assignedTenders.push((await getGemTenderById({ id: gemTender.id })) || gemTender);
                },
            };
        },
    });

    if (assignedTenders.length) {
        await notifyGemTendersBulkAssigned({
            tenders: assignedTenders,
            assigneeUser,
            assignedByUser: currentUser,
        });
    }
    return result;
}

/** Super admin: unlock, or lock again with the reason derived from each tender's state. */
export async function bulkSetGemTenderLock({ body, cookie, set }) {
    const start = await startBulk({ body, cookie, set });
    if (start.response) return start.response;
    const { currentUser, comment, ids } = start;

    if (!currentUser.super_admin) {
        set.status = 403;
        return { error: "Only a super admin can lock or unlock tenders" };
    }
    const lock = body?.locked === true;

    return await runBulk({
        ids,
        currentUser,
        comment,
        verb: lock ? "Locked" : "Unlocked",
        set,
        handle: async (gemTender) => {
            if (isTenderLocked(gemTender) === lock) return { skip: true };
            if (!lock) {
                await unlockGemTenderById({ id: gemTender.id });
                return { activities: ["Unlocked tender"] };
            }
            const relock = relockStateOf(gemTender);
            if (!relock) {
                return { error: "No lock reason (not filed, not eligible, out of scope, missed or unattended)" };
            }
            await updateGemTenderById({ id: gemTender.id, locked: true, ...relock });
            return { activities: [`Locked tender again: ${relock.lock_message}`] };
        },
    });
}

/**
 * One-off GeM free-text search from the tenders list (Add tender).
 * One line = one search; first result only.
 * GeM bid numbers use advance-search #bno; other free text uses All Bids Contains.
 */
export async function startGemAdhocTenderScan({ body, cookie, set }) {
    const auth = await requireGemTendersUser({ cookie, set });
    if (auth.error) {
        return { error: auth.error, processing: false };
    }
    const currentUser = auth.currentUser;

    const rawQueries = Array.isArray(body?.queries)
        ? body.queries
        : String(body?.query || "")
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter(Boolean);

    const queries = [];
    const seen = new Set();
    for (const raw of rawQueries) {
        const query = asText(raw).trim();
        if (!query || seen.has(query.toLowerCase())) continue;
        seen.add(query.toLowerCase());
        queries.push(query.slice(0, 255));
        if (queries.length >= 50) break;
    }

    if (!queries.length) {
        set.status = 400;
        return { error: "At least one search text is required", processing: false };
    }

    const bidNumberRe = /^GEM\/\d{4}\/B\/\d+$/i;
    const keywords = queries.map((keyword) => {
        const isBid = bidNumberRe.test(keyword);
        return {
            keyword,
            exact_search: false,
            search_mode: isBid ? "advance_search" : "all_bids",
            first_result_only: true,
        };
    });

    const runAiAnalysis = !!body?.run_ai_analysis;
    // Services import each other both ways, so load the AI service lazily.
    const aiService = runAiAnalysis ? await import("./gem_tender_ai_analysis.js") : null;
    if (aiService) {
        const setupError = await aiService.getGemTenderAiSetupError();
        if (setupError) {
            set.status = 400;
            return { error: setupError, processing: false };
        }
    }

    const runId = await createGemTenderScanRun({
        keyword_count: keywords.length,
        created_by: currentUser.id,
        scan_type: GEM_TENDER_SCAN_TYPES.ADHOC,
    });
    if (!runId) {
        set.status = 400;
        return { error: "Failed to create scan run", processing: false };
    }

    const job = enqueueGemScanJob({
        runId,
        keywords,
        createdBy: currentUser.id,
        onInserted: aiService
            ? (tenderIds) =>
                  aiService.runGemTenderAiAnalysisForTenders({
                      tenderIds,
                      currentUser,
                      scanRunId: runId,
                  })
            : null,
    });
    if (!job) {
        set.status = 400;
        return { error: "Failed to queue GeM scan", processing: false };
    }

    set.status = 202;
    const label =
        queries.length === 1
            ? `“${queries[0]}”`
            : `${queries.length} search texts`;
    return {
        message: `Scan queued for ${label}. Matching tenders will be added shortly.`,
        processing: true,
        job_id: job.id,
        count: queries.length,
        run: await getGemTenderScanRunById({ id: runId }),
    };
}
