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

export async function sendSmtpTestEmail(account, { to }) {
    await createSmtpTransport(account).sendMail({
        from: account.from_name
            ? { name: account.from_name, address: account.from_email }
            : account.from_email,
        to,
        subject: "SMTP test — HammerByte",
        text: "This is a test email confirming your SMTP account settings work.",
    });
}
