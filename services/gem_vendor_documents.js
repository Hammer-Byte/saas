import { join } from "node:path";
import { unlink } from "node:fs/promises";
import { filer, logger } from "@hammerbyte/utils";
import {
    createMedia,
    deleteMediaById,
    getMediaById,
    updateMediaById,
} from "../db/media.js";
import {
    countGemVendorDocumentsByMediaId,
    createGemVendorDocument,
    deleteGemVendorDocumentById,
    getGemVendorDocumentById,
    updateGemVendorDocumentById,
} from "../db/gem_vendor_documents.js";
import { getGemVendorById } from "../db/gem_vendors.js";
import {
    GEM_SCANNER_FEATURES,
    hasGemScannerAccess,
    requireGemScannerAuthority,
    scannerAuthError,
} from "./gem_scanner_access.js";

export function canManageGemVendorDocuments(currentUser) {
    if (!currentUser?.id) return false;
    return hasGemScannerAccess(
        {
            authorities: currentUser.authorities,
            super_admin: !!currentUser.super_admin,
        },
        GEM_SCANNER_FEATURES.VENDORS,
    );
}

async function requireVendorDocsManager({ cookie, set }) {
    return await requireGemScannerAuthority({
        cookie,
        set,
        all: [GEM_SCANNER_FEATURES.VENDORS],
    });
}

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
    const size = Number(uploadedFile.size || 0);
    const type = uploadedFile.type || "unknown";
    const extension = filer.getExtensionByFileName(name);
    const file = extension
        ? `${filer.generateRandomFileName()}.${extension}`
        : filer.generateRandomFileName();
    const diskPath = join(Bun.env.DIRECTORY_MEDIA, file);

    logger.info(
        `storeUploadedFile start | name=${name} type=${type} size=${size} bytes | disk=${diskPath}`,
    );
    await Bun.write(diskPath, uploadedFile);
    logger.info(`storeUploadedFile done | name=${name} disk=${file} size=${size} bytes`);
    return { name, file, size, type };
}

export async function addGemVendorDocument({ body, cookie, set }) {
    const currentUser = await requireVendorDocsManager({ cookie, set });
    if (!currentUser) return scannerAuthError(set);

    try {
        const vendorId = Number(body.vendor_id);
        if (!(vendorId >= 1)) {
            set.status = 400;
            return { error: "Vendor is required" };
        }

        const vendor = await getGemVendorById({ id: vendorId });
        if (!vendor) {
            set.status = 404;
            return { error: "Vendor not found" };
        }

        const uploadedFile = body.file;
        if (!uploadedFile) {
            logger.error("addGemVendorDocument: missing file in body");
            set.status = 400;
            return { error: "File is required" };
        }

        logger.info(
            `addGemVendorDocument start | vendorId=${vendorId} name=${uploadedFile.name} size=${uploadedFile.size}`,
        );

        const { name, file, size } = await storeUploadedFile(uploadedFile);
        const mediaId = await createMedia({ name, file });
        if (!mediaId) {
            await removeMediaFile(file);
            set.status = 400;
            return { error: "Failed to create media" };
        }

        const id = await createGemVendorDocument({
            vendor_id: vendorId,
            media_id: mediaId,
            description: body.description?.trim() || null,
        });

        if (!id) {
            await removeMediaFile(file);
            await deleteMediaById({ id: mediaId });
            set.status = 400;
            return { error: "Failed to create vendor document" };
        }

        const document = await getGemVendorDocumentById({ id });
        logger.success(
            `addGemVendorDocument success | id=${id} vendorId=${vendorId} mediaId=${mediaId} name=${name} size=${size}`,
        );
        set.status = 201;
        return { message: "Vendor document created", document };
    } catch (error) {
        logger.error(`addGemVendorDocument failed: ${error?.message || error}`);
        if (error?.stack) logger.error(error.stack);
        set.status = 500;
        return { error: error?.message || "Failed to upload document" };
    }
}

export async function updateGemVendorDocument({ params, body, cookie, set }) {
    const currentUser = await requireVendorDocsManager({ cookie, set });
    if (!currentUser) return scannerAuthError(set);

    try {
        const document = await getGemVendorDocumentById({ id: params.id });
        if (!document) {
            set.status = 404;
            return { error: "Vendor document not found" };
        }

        const uploadedFile =
            body.file && typeof body.file === "object" && Number(body.file.size || 0) > 0
                ? body.file
                : null;

        logger.info(
            `updateGemVendorDocument start | id=${params.id} replaceFile=${!!uploadedFile}`,
        );

        if (uploadedFile) {
            const media = await getMediaById({ id: document.media_id });
            if (!media) {
                set.status = 404;
                return { error: "Media not found" };
            }

            const { name, file, size } = await storeUploadedFile(uploadedFile);
            await removeMediaFile(media.file);
            await updateMediaById({ id: media.id, name, file });
            logger.info(
                `updateGemVendorDocument file replaced | id=${document.id} mediaId=${media.id} name=${name} size=${size}`,
            );
        }

        await updateGemVendorDocumentById({
            id: document.id,
            description: body.description?.trim() || null,
        });

        const updated = await getGemVendorDocumentById({ id: document.id });
        logger.success(`updateGemVendorDocument success | id=${document.id}`);
        set.status = 200;
        return { message: "Vendor document updated", document: updated };
    } catch (error) {
        logger.error(`updateGemVendorDocument failed: ${error?.message || error}`);
        if (error?.stack) logger.error(error.stack);
        set.status = 500;
        return { error: error?.message || "Failed to update document" };
    }
}

export async function deleteGemVendorDocument({ params, cookie, set }) {
    const currentUser = await requireVendorDocsManager({ cookie, set });
    if (!currentUser) return scannerAuthError(set);

    try {
        const document = await getGemVendorDocumentById({ id: params.id });
        if (!document) {
            set.status = 404;
            return { error: "Vendor document not found" };
        }

        const media = await getMediaById({ id: document.media_id });
        await deleteGemVendorDocumentById({ id: document.id });

        if (media) {
            const remaining = await countGemVendorDocumentsByMediaId({ media_id: media.id });
            if (remaining === 0) {
                await removeMediaFile(media.file);
                await deleteMediaById({ id: media.id });
            }
        }

        logger.success(`deleteGemVendorDocument success | id=${params.id}`);
        set.status = 200;
        return { message: "Vendor document deleted" };
    } catch (error) {
        logger.error(`deleteGemVendorDocument failed: ${error?.message || error}`);
        if (error?.stack) logger.error(error.stack);
        set.status = 500;
        return { error: error?.message || "Failed to delete document" };
    }
}
