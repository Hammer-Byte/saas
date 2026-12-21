import { GEM_TENDER_EMAIL_DEFAULT_CC } from "../constants.js";
import { getGemTenderById } from "../db/gem_tenders.js";
import {
    createGemTenderEmail,
    getAllGemTenderEmailsByTenderId,
    getGemTenderEmailById,
} from "../db/gem_tender_emails.js";
import {
    getAllUserSmtpAccountsByUserId,
    getUserSmtpAccountById,
} from "../db/user_smtp_accounts.js";
import { htmlToPlainText, sendSmtpEmail, toSmtpAccount } from "../libs/smtp.js";
import { getCurrentUser } from "./authentication.js";
import { canUseGemTenders, logGemTenderActivity } from "./gem_tenders.js";

const MAX_RECIPIENTS = 20;
const MAX_BODY_CHARS = 200000;
const EMAIL_PATTERN = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

async function requireTenderUser({ cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized" };
    }
    if (!canUseGemTenders(currentUser)) {
        set.status = 403;
        return { error: "Missing authority" };
    }
    return { currentUser };
}

/** Splits "a@x.com, b@y.com" into a de-duplicated lowercase list; `invalid` holds rejected entries. */
function parseEmailList(value) {
    const parts = String(value || "")
        .split(/[\s,;]+/)
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);
    const emails = [...new Set(parts.filter((item) => EMAIL_PATTERN.test(item)))];
    const invalid = parts.filter((item) => !EMAIL_PATTERN.test(item));
    return { emails, invalid };
}

/** The sender's own SMTP accounts, default first. Never includes passwords. */
export async function getSmtpAccountsForTenderEmail({ user_id }) {
    return (await getAllUserSmtpAccountsByUserId({ user_id })).map((account) => ({
        id: account.id,
        label: account.label,
        from_email: account.from_email,
        from_name: account.from_name,
        is_default: !!account.is_default,
    }));
}

export function defaultTenderEmailCc() {
    return GEM_TENDER_EMAIL_DEFAULT_CC;
}

export async function getGemTenderEmails({ query, cookie, set }) {
    const gate = await requireTenderUser({ cookie, set });
    if (gate.error) return { error: gate.error };
    set.status = 200;
    return { emails: await getAllGemTenderEmailsByTenderId({ gem_tender_id: query.gem_tender_id }) };
}

export async function getGemTenderEmail({ params, cookie, set }) {
    const gate = await requireTenderUser({ cookie, set });
    if (gate.error) return { error: gate.error };
    const email = await getGemTenderEmailById({ id: params.id });
    if (!email) {
        set.status = 404;
        return { error: "Email not found" };
    }
    set.status = 200;
    return { email };
}

export async function addGemTenderEmail({ body, cookie, set }) {
    const gate = await requireTenderUser({ cookie, set });
    if (gate.error) return { error: gate.error };
    const { currentUser } = gate;

    const existingTender = await getGemTenderById({ id: body.gem_tender_id });
    if (!existingTender) {
        set.status = 404;
        return { error: "Tender not found" };
    }

    const to = parseEmailList(body.to);
    const cc = parseEmailList(body.cc);
    if (!to.emails.length) {
        set.status = 400;
        return { error: "Add at least one valid recipient in To" };
    }
    const invalid = [...to.invalid, ...cc.invalid];
    if (invalid.length) {
        set.status = 400;
        return { error: `Invalid email address: ${invalid.slice(0, 3).join(", ")}` };
    }
    if (to.emails.length > MAX_RECIPIENTS || cc.emails.length > MAX_RECIPIENTS) {
        set.status = 400;
        return { error: `At most ${MAX_RECIPIENTS} addresses in To and in CC` };
    }

    const subject = String(body.subject || "").trim().replace(/\s+/g, " ");
    const bodyHtml = String(body.body_html || "").trim();
    if (!subject) {
        set.status = 400;
        return { error: "Subject is required" };
    }
    if (!htmlToPlainText(bodyHtml)) {
        set.status = 400;
        return { error: "Email body is empty" };
    }
    if (bodyHtml.length > MAX_BODY_CHARS) {
        set.status = 400;
        return { error: "Email body is too long" };
    }

    // Only the sender's own accounts. With several, the caller picks one; otherwise the default (or only) one.
    let smtpAccount;
    if (body.smtp_account_id) {
        smtpAccount = await getUserSmtpAccountById({ id: body.smtp_account_id });
        if (!smtpAccount || Number(smtpAccount.user_id) !== Number(currentUser.id)) {
            set.status = 404;
            return { error: "SMTP account not found" };
        }
    } else {
        const accounts = await getAllUserSmtpAccountsByUserId({ user_id: currentUser.id });
        const defaultAccount = accounts.find((account) => account.is_default) || accounts[0];
        smtpAccount = defaultAccount ? await getUserSmtpAccountById({ id: defaultAccount.id }) : null;
    }
    if (!smtpAccount) {
        set.status = 400;
        return { error: "Add an SMTP account in your profile first" };
    }

    let messageId;
    try {
        messageId = await sendSmtpEmail(await toSmtpAccount(smtpAccount), {
            to: to.emails.join(", "),
            cc: cc.emails.join(", "),
            subject,
            html: bodyHtml,
        });
    } catch (error) {
        set.status = 400;
        return { error: `Could not send: ${String(error?.message || error).slice(0, 300)}` };
    }

    const emailId = await createGemTenderEmail({
        gem_tender_id: existingTender.id,
        sent_by: currentUser.id,
        smtp_account_id: smtpAccount.id,
        from_email: smtpAccount.from_email,
        to_emails: to.emails.join(", "),
        cc_emails: cc.emails.length ? cc.emails.join(", ") : null,
        subject: subject.slice(0, 255),
        body_html: bodyHtml,
        message_id: messageId,
    });
    await logGemTenderActivity({
        gem_tender_id: existingTender.id,
        user_id: currentUser.id,
        activity: `Sent email "${subject}" to ${to.emails.join(", ")}`,
    });

    set.status = 201;
    return {
        message: "Email sent",
        emails: await getAllGemTenderEmailsByTenderId({ gem_tender_id: existingTender.id }),
        email_id: emailId,
    };
}
