import { join } from "node:path";
import { unlink } from "node:fs/promises";
import { filer, logger } from "@hammerbyte/utils";
import { LEAD_COMMUNICATION_CHANNELS } from "../constants.js";
import { createMedia, deleteMediaById } from "../db/media.js";
import { getLeadById } from "../db/leads.js";
import {
    createLeadCommunication,
    createLeadCommunicationAttachment,
    getLeadCommunicationAttachmentsByCommunicationIds,
    getLeadCommunicationsByLeadId,
} from "../db/lead_communications.js";
import { requireCrmUser } from "./crm.js";

async function removeMediaFile(fileName) {
    if (!fileName) return;
    try {
        await unlink(join(Bun.env.DIRECTORY_MEDIA, fileName));
    } catch (error) {
        logger.error(`removeMediaFile unlink: ${error}`);
    }
}

async function storeUploadedFile(uploadedFile) {
    const name = String(uploadedFile.name || "file").slice(0, 64);
    const extension = filer.getExtensionByFileName(name);
    const file = extension
        ? `${filer.generateRandomFileName()}.${extension}`
        : filer.generateRandomFileName();
    await Bun.write(join(Bun.env.DIRECTORY_MEDIA, file), uploadedFile);
    return { name, file };
}

export async function attachCommunicationsAttachments(communications) {
    const rows = Array.isArray(communications) ? communications : [];
    if (!rows.length) {
        return [];
    }

    const attachments = await getLeadCommunicationAttachmentsByCommunicationIds({
        communication_ids: rows.map((row) => row.id),
    });
    const byCommId = new Map();
    for (const attachment of attachments) {
        const key = Number(attachment.communication_id);
        if (!byCommId.has(key)) {
            byCommId.set(key, []);
        }
        byCommId.get(key).push({
            id: attachment.id,
            media_id: attachment.media_id,
            name: attachment.attachment_name || "Attachment",
        });
    }

    return rows.map((row) => ({
        ...row,
        attachments: byCommId.get(Number(row.id)) || [],
    }));
}

export async function listLeadCommunicationsWithAttachments({ lead_id }) {
    const communications = await getLeadCommunicationsByLeadId({ lead_id });
    return attachCommunicationsAttachments(communications);
}

export async function addLeadEmailCommunication({ body, cookie, set }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const lead = await getLeadById({ id: body.lead_id });
    if (!lead) {
        set.status = 404;
        return { error: "Lead not found" };
    }

    const to_address = String(body.to || body.to_address || "")
        .trim()
        .toLowerCase();
    if (!to_address || !to_address.includes("@") || to_address.length > 255) {
        set.status = 400;
        return { error: "Enter a valid To email" };
    }

    const from_address = String(body.from || body.from_address || "")
        .trim()
        .toLowerCase();
    if (!from_address || !from_address.includes("@") || from_address.length > 255) {
        set.status = 400;
        return { error: "Enter a valid From email" };
    }

    const subject = String(body.subject || "").trim();
    if (!subject) {
        set.status = 400;
        return { error: "Subject is required" };
    }
    if (subject.length > 512) {
        set.status = 400;
        return { error: "Subject is too long" };
    }

    const emailBody = String(body.body || "").trim();
    if (!emailBody) {
        set.status = 400;
        return { error: "Body is required" };
    }

    const rawFiles = body?.files ?? body?.file;
    const files = (Array.isArray(rawFiles) ? rawFiles : rawFiles ? [rawFiles] : []).filter(
        (file) => file && typeof file === "object" && Number(file.size) > 0,
    );

    const storedMedia = [];
    try {
        for (const uploadedFile of files) {
            const stored = await storeUploadedFile(uploadedFile);
            const mediaId = await createMedia({
                name: stored.name,
                file: stored.file,
            });
            if (!mediaId) {
                await removeMediaFile(stored.file);
                throw new Error("Failed to store attachment");
            }
            storedMedia.push({ id: mediaId, file: stored.file, name: stored.name });
        }

        const communicationId = await createLeadCommunication({
            lead_id: lead.id,
            channel: LEAD_COMMUNICATION_CHANNELS.EMAIL,
            to_address,
            from_address,
            subject,
            body: emailBody,
        });
        if (!communicationId) {
            throw new Error("Failed to save email entry");
        }

        for (const media of storedMedia) {
            const attachmentId = await createLeadCommunicationAttachment({
                communication_id: communicationId,
                media_id: media.id,
            });
            if (!attachmentId) {
                throw new Error("Failed to link attachment");
            }
        }

        set.status = 201;
        return {
            message: "Email entry added",
            id: communicationId,
        };
    } catch (error) {
        logger.error(`addLeadEmailCommunication: ${error}`);
        for (const media of storedMedia) {
            await removeMediaFile(media.file);
            await deleteMediaById({ id: media.id }).catch(() => {});
        }
        set.status = 500;
        return { error: error?.message || "Failed to add email entry" };
    }
}
