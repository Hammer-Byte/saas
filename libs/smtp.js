import nodemailer from "nodemailer";

const ALGORITHM = "AES-GCM";

async function getKey() {
    const secret = Bun.env.SMTP_ENCRYPTION_KEY || Bun.env.MYSQL_PASSWORD;
    if (!secret) {
        throw new Error("SMTP_ENCRYPTION_KEY is not configured");
    }
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
    return crypto.subtle.importKey("raw", digest, ALGORITHM, false, ["encrypt", "decrypt"]);
}

export async function encryptSmtpPassword(plain) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt(
        { name: ALGORITHM, iv },
        await getKey(),
        new TextEncoder().encode(plain),
    );
    return `${Buffer.from(iv).toString("base64")}.${Buffer.from(cipher).toString("base64")}`;
}

export async function decryptSmtpPassword(stored) {
    const [iv, cipher] = String(stored || "").split(".");
    const plain = await crypto.subtle.decrypt(
        { name: ALGORITHM, iv: Buffer.from(iv, "base64") },
        await getKey(),
        Buffer.from(cipher, "base64"),
    );
    return new TextDecoder().decode(plain);
}

function createSmtpTransport({ host, port, secure, username, password }) {
    return nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user: username, pass: password },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
    });
}

export async function verifySmtpConnection(account) {
    await createSmtpTransport(account).verify();
}

/** Turns a USER_SMTP_ACCOUNTS row into the plain-password shape the send helpers expect. */
export async function toSmtpAccount(row) {
    return {
        host: row.host,
        port: row.port,
        secure: !!row.secure,
        username: row.username,
        password: await decryptSmtpPassword(row.password_encrypted),
        from_name: row.from_name || null,
        from_email: row.from_email,
    };
}

/** Plain-text alternative for an HTML body (also used as the text part of HTML mails). */
export function htmlToPlainText(html) {
    return String(html || "")
        .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

/** Sends one mail through a user's SMTP account. Give `html` and/or `text`. Returns the message id. */
export async function sendSmtpEmail(account, { to, cc, subject, html, text }) {
    const info = await createSmtpTransport(account).sendMail({
        from: account.from_name
            ? { name: account.from_name, address: account.from_email }
            : account.from_email,
        to,
        ...(cc ? { cc } : {}),
        subject,
        ...(html ? { html, text: text || htmlToPlainText(html) } : { text }),
    });
    return info?.messageId || null;
}

export async function sendSmtpTestEmail(account, { to }) {
    await sendSmtpEmail(account, {
        to,
        subject: "SMTP test — HammerByte",
        text: "This is a test email confirming your SMTP account settings work.",
    });
}
