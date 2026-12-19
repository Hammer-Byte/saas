import {
    GEM_TENDER_ELIGIBILITY_CHOICES,
    GEM_TENDER_ELIGIBILITY_CHOICE_LABELS,
    GEM_TENDER_LOCK_MESSAGES,
    GEM_TENDER_STAGES,
} from "../constants.js";

/** Negative choices lock the tender with these messages. */
const ELIGIBILITY_LOCK_MESSAGES = {
    [GEM_TENDER_ELIGIBILITY_CHOICES.INELIGIBLE]: GEM_TENDER_LOCK_MESSAGES.NOT_ELIGIBLE,
    [GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE]: GEM_TENDER_LOCK_MESSAGES.OUT_OF_SCOPE,
};

export function eligibilityLabel(choice) {
    return GEM_TENDER_ELIGIBILITY_CHOICE_LABELS[choice] || "Not decided";
}

export function eligibilityFlags(choice) {
    return {
        eligible: choice === GEM_TENDER_ELIGIBILITY_CHOICES.ELIGIBLE,
        probably_eligible: choice === GEM_TENDER_ELIGIBILITY_CHOICES.PROBABLY_ELIGIBLE,
        in_scope: choice === GEM_TENDER_ELIGIBILITY_CHOICES.IN_SCOPE,
        ineligible: choice === GEM_TENDER_ELIGIBILITY_CHOICES.INELIGIBLE,
        out_of_scope: choice === GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE,
        requires_review: choice === GEM_TENDER_ELIGIBILITY_CHOICES.REQUIRES_REVIEW,
    };
}

/** Eligible, Probably eligible, and In scope all allow stage / quote / docs / vendors. */
export function isWorkableEligibilityChoice(choice) {
    return (
        choice === GEM_TENDER_ELIGIBILITY_CHOICES.ELIGIBLE ||
        choice === GEM_TENDER_ELIGIBILITY_CHOICES.PROBABLY_ELIGIBLE ||
        choice === GEM_TENDER_ELIGIBILITY_CHOICES.IN_SCOPE
    );
}

/** Patch fields for an eligibility choice (lock + clear stage on negative choices). */
export function eligibilityPatch({ choice }) {
    const patch = { ...eligibilityFlags(choice) };
    if (isWorkableEligibilityChoice(choice)) {
        if (
            choice === GEM_TENDER_ELIGIBILITY_CHOICES.ELIGIBLE ||
            choice === GEM_TENDER_ELIGIBILITY_CHOICES.PROBABLY_ELIGIBLE
        ) {
            patch.stage = GEM_TENDER_STAGES.READY_TO_START;
        }
        return patch;
    }
    // Requires review is a peer choice: clear stage, do not lock or hide.
    if (choice === GEM_TENDER_ELIGIBILITY_CHOICES.REQUIRES_REVIEW) {
        patch.stage = null;
        return patch;
    }
    patch.stage = null;
    patch.locked = true;
    patch.lock_message = ELIGIBILITY_LOCK_MESSAGES[choice];
    patch.hidden = true;
    return patch;
}
