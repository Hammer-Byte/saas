import { logger } from "@hammerbyte/utils";
import { GEM_TENDER_PRIORITIES } from "../constants.js";
import {
    getGemTenderById,
    getGemTenderIdsForPriorityAssign,
    getGemTendersForPriorityAssignByIds,
    updateGemTenderAutoPriorityById,
} from "../db/gem_tenders.js";
import { getIstDateTime, toDbDateTime } from "./date.js";

const HOUR_MS = 60 * 60 * 1000;
const P1_P2_WINDOW_MS = 48 * HOUR_MS;
const P4_WINDOW_MS = 7 * 24 * HOUR_MS;

/**
 * Gujarat state spellings plus municipal corporations, municipalities, and common aliases.
 * Compiled from Gujarat urban local bodies; scans match this static list, not a live fetch.
 */
export const GUJARAT_PRIORITY_KEYWORDS = [
    "Gujarat",
    "Gujrat",
    "ગુજરાત",
    "गुजरात",
    "Ahmedabad",
    "Ahmadabad",
    "Amdavad",
    "Surat",
    "Vadodara",
    "Baroda",
    "Rajkot",
    "Bhavnagar",
    "Jamnagar",
    "Junagadh",
    "Gandhinagar",
    "Gandhidham",
    "Anand",
    "Karamsad",
    "Navsari",
    "Vijalpor",
    "Morbi",
    "Nadiad",
    "Surendranagar",
    "Bharuch",
    "Mehsana",
    "Mahesana",
    "Bhuj",
    "Porbandar",
    "Chhaya",
    "Palanpur",
    "Valsad",
    "Vapi",
    "Gondal",
    "Veraval",
    "Godhra",
    "Patan",
    "Kalol",
    "Dahod",
    "Botad",
    "Amreli",
    "Deesa",
    "Jetpur",
    "Jetur",
    "Himmatnagar",
    "Himatnagar",
    "Dholka",
    "Viramgam",
    "Bavla",
    "Dhandhuka",
    "Sanand",
    "Bareja",
    "Gadhada",
    "Gadhda",
    "Barwala",
    "Kapadvanj",
    "Kheda",
    "Mehmedabad",
    "Chaklasi",
    "Dakor",
    "Kathlal",
    "Mahudha",
    "Mahuda",
    "Thasra",
    "Kanjari",
    "Dhrangadhara",
    "Dhrangadhra",
    "Limbdi",
    "Thangadh",
    "Chotila",
    "Patadi",
    "Mahuva",
    "Palitana",
    "Shihor",
    "Gariadhar",
    "Talaja",
    "Vallabhipur",
    "Savarkundla",
    "Babra",
    "Bagasara",
    "Jafrabad",
    "Rajula",
    "Lathi",
    "Chalala",
    "Damnagar",
    "Dhari",
    "Una",
    "Kodinar",
    "Sutrapada",
    "Talala",
    "Keshod",
    "Mangrol",
    "Manavadar",
    "Vanthali",
    "Visavadar",
    "Bantwa",
    "Chorwad",
    "Chorvad",
    "Dahegam",
    "Dehgam",
    "Mansa",
    "Modasa",
    "Bayad",
    "Kadi",
    "Unjha",
    "Vadnagar",
    "Visnagar",
    "Vijapur",
    "Kheralu",
    "Becharaji",
    "Siddhpur",
    "Radhanpur",
    "Chanasma",
    "Harij",
    "Idar",
    "Khedbrahma",
    "Prantij",
    "Talod",
    "Vadali",
    "Tharad",
    "Dhanera",
    "Bhabhar",
    "Thara",
    "Dhoraji",
    "Upleta",
    "Jasdan",
    "Bhayavadar",
    "Okha",
    "Khambhaliya",
    "Khambhalia",
    "Dwarka",
    "Salaya",
    "Bhanvad",
    "Jamraval",
    "Dhrol",
    "Jamjodhpur",
    "Kalavad",
    "Sikka",
    "Anjar",
    "Mandvi",
    "Bhachau",
    "Nakhatrana",
    "Rapar",
    "Mundra",
    "Halvad",
    "Wankaner",
    "Maliya",
    "Tankara",
    "Ranavav",
    "Kutiyana",
    "Bardoli",
    "Kadodara",
    "Tarsadi",
    "Ankleswar",
    "Ankleshwar",
    "Anklesvar",
    "Jambusar",
    "Amod",
    "Rajpipla",
    "Bilimora",
    "Gandevi",
    "Vyara",
    "Songadh",
    "Pardi",
    "Umargam",
    "Dharampur",
    "Dabhoi",
    "Karjan",
    "Padra",
    "Savli",
    "Waghodiya",
    "Borsad",
    "Khambhat",
    "Petlad",
    "Umreth",
    "Anklav",
    "Sojitra",
    "Boriavi",
    "Vallabh Vidyanagar",
    "Chhota Udaipur",
    "Chhota-Udaipur",
    "Chhota Udepur",
    "Chhota-Udepur",
    "Chhotaudepur",
    "Bodeli",
    "Jhalod",
    "Devgadh Baria",
    "Devgadbaria",
    "Lunawada",
    "Balasinor",
    "Santrampur",
    "Halol",
    "Shehera",
];

function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function keywordPattern(keyword) {
    const escaped = escapeRegExp(keyword).replace(/\\ /g, "\\s+").replace(/ /g, "\\s+");
    return new RegExp(
        `(^|[^A-Za-z0-9\\u0900-\\u097F\\u0A80-\\u0AFF])${escaped}(?=$|[^A-Za-z0-9\\u0900-\\u097F\\u0A80-\\u0AFF])`,
        "i",
    );
}

const GUJARAT_KEYWORD_PATTERNS = GUJARAT_PRIORITY_KEYWORDS.map(keywordPattern);

function flagOn(value) {
    return value === true || value === 1 || value === "1";
}

function wallClockMs(value) {
    const db = toDbDateTime(value);
    if (!db) return null;
    const match = db.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
    if (!match) return null;
    return Date.UTC(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        Number(match[4]),
        Number(match[5]),
        Number(match[6]),
    );
}

function remainingMs(endDateTime, now) {
    const endMs = wallClockMs(endDateTime);
    const nowMs = wallClockMs(getIstDateTime(now));
    if (endMs == null || nowMs == null) return null;
    return endMs - nowMs;
}

export function gemTenderSearchText(tender = {}) {
    return [
        tender.location,
        tender.ministry,
        tender.department,
        tender.organization,
        tender.office,
        tender.buyer_name,
        tender.extracted_text,
    ]
        .map((part) => String(part || "").trim())
        .filter(Boolean)
        .join("\n");
}

export function tenderMentionsGujarat(tender = {}) {
    const haystack = gemTenderSearchText(tender);
    if (!haystack) return false;
    return GUJARAT_KEYWORD_PATTERNS.some((pattern) => pattern.test(haystack));
}

/**
 * Highest matching rule wins: P1, P2, P3, P4, else P5.
 * Time windows use IST wall-clock. Past-due and missing end dates are P5.
 */
export function computeGemTenderPriority(tender = {}, now = new Date()) {
    const remaining = remainingMs(tender.end_date_time, now);
    const stillOpen = remaining != null && remaining > 0;
    if (!stillOpen) {
        return GEM_TENDER_PRIORITIES.P5;
    }

    const eligible = flagOn(tender.eligible);
    const probablyEligible = flagOn(tender.probably_eligible);
    const requiresReview = flagOn(tender.requires_review);

    if (eligible && remaining <= P1_P2_WINDOW_MS) {
        return GEM_TENDER_PRIORITIES.P1;
    }
    if (probablyEligible && remaining <= P1_P2_WINDOW_MS) {
        return GEM_TENDER_PRIORITIES.P2;
    }
    if (tenderMentionsGujarat(tender)) {
        return GEM_TENDER_PRIORITIES.P3;
    }
    if (
        (eligible || probablyEligible || requiresReview) &&
        remaining <= P4_WINDOW_MS
    ) {
        return GEM_TENDER_PRIORITIES.P4;
    }
    return GEM_TENDER_PRIORITIES.P5;
}

export async function assignGemTenderPriorityById({ id, now = new Date() } = {}) {
    const tenderId = Number(id);
    if (!(tenderId >= 1)) return false;

    const tender = await getGemTenderById({ id: tenderId });
    if (!tender) return false;
    if (flagOn(tender.priority_manual)) return false;

    const nextPriority = computeGemTenderPriority(tender, now);
    const currentPriority = String(tender.priority || "").toLowerCase();
    if (currentPriority === nextPriority) return false;

    await updateGemTenderAutoPriorityById({ id: tenderId, priority: nextPriority });
    return true;
}

const PRIORITY_ASSIGN_BATCH_SIZE = 40;

export async function assignOpenGemTenderPriorities({ now = new Date() } = {}) {
    const tenderIds = await getGemTenderIdsForPriorityAssign();
    let updated = 0;
    for (let offset = 0; offset < tenderIds.length; offset += PRIORITY_ASSIGN_BATCH_SIZE) {
        const batchIds = tenderIds.slice(offset, offset + PRIORITY_ASSIGN_BATCH_SIZE);
        const rows = await getGemTendersForPriorityAssignByIds({ ids: batchIds });
        for (const tender of rows || []) {
            if (flagOn(tender.priority_manual)) continue;
            const nextPriority = computeGemTenderPriority(tender, now);
            const currentPriority = String(tender.priority || "").toLowerCase();
            if (currentPriority === nextPriority) continue;
            try {
                await updateGemTenderAutoPriorityById({
                    id: tender.id,
                    priority: nextPriority,
                });
                updated += 1;
            } catch (error) {
                logger.error(`assignOpenGemTenderPriorities #${tender.id}: ${error}`);
            }
        }
    }
    return updated;
}
