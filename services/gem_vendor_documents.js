import { join } from "node:path";
import { access, mkdtemp, readFile, rm, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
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

function looksLikePdfNameOrMime(uploadedFile) {
    const name = String(uploadedFile?.name || "").toLowerCase();
    const type = String(uploadedFile?.type || "").toLowerCase();
    return name.endsWith(".pdf") || type === "application/pdf";
}

async function hasPdfMagic(uploadedFile) {
    const header = Buffer.from(await uploadedFile.slice(0, 5).arrayBuffer()).toString("latin1");
    return header === "%PDF-";
}

async function assertVendorDocumentPdf(uploadedFile, set) {
    if (!looksLikePdfNameOrMime(uploadedFile) || !(await hasPdfMagic(uploadedFile))) {
        set.status = 400;
        return { error: "Only PDF files are allowed" };
    }
    return null;
}

async function fileHasPdfMagic(diskPath) {
    const file = Bun.file(diskPath);
    if (!(await file.exists()) || file.size < 5) return false;
    const header = Buffer.from(await file.slice(0, 5).arrayBuffer()).toString("latin1");
    return header === "%PDF-";
}

async function spawnCapture(command, args) {
    const process = Bun.spawn([command, ...args], {
        stdout: "pipe",
        stderr: "pipe",
    });
    const stdout = await new Response(process.stdout).text();
    const stderr = await new Response(process.stderr).text();
    const code = await process.exited;
    return { code, stdout, stderr };
}

async function storeUploadedFile(uploadedFile) {
    const name = String(uploadedFile.name || "file").slice(0, 64);
    const size = Number(uploadedFile.size || 0);
    const type = uploadedFile.type || "unknown";
    const extension = filer.getExtensionByFileName(name) || "pdf";
    const file = `${filer.generateRandomFileName()}.${extension}`;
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

        const pdfError = await assertVendorDocumentPdf(uploadedFile, set);
        if (pdfError) return pdfError;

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
            const pdfError = await assertVendorDocumentPdf(uploadedFile, set);
            if (pdfError) return pdfError;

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

        const updatedDocument = await getGemVendorDocumentById({ id: document.id });
        logger.success(`updateGemVendorDocument success | id=${document.id}`);
        set.status = 200;
        return { message: "Vendor document updated", document: updatedDocument };
    } catch (error) {
        logger.error(`updateGemVendorDocument failed: ${error?.message || error}`);
        if (error?.stack) logger.error(error.stack);
        set.status = 500;
        return { error: error?.message || "Failed to update document" };
    }
}

export async function mergeGemVendorDocuments({ body, cookie, set }) {
    const currentUser = await requireVendorDocsManager({ cookie, set });
    if (!currentUser) return scannerAuthError(set);

    let workDir = null;
    try {
        const vendorId = Number(body?.vendor_id);
        const documentIds = Array.isArray(body?.document_ids)
            ? body.document_ids.map((id) => Number(id)).filter((id) => id >= 1)
            : [];

        if (!(vendorId >= 1)) {
            set.status = 400;
            return { error: "Vendor is required" };
        }
        if (!documentIds.length) {
            set.status = 400;
            return { error: "Select at least one document" };
        }
        if (new Set(documentIds).size !== documentIds.length) {
            set.status = 400;
            return { error: "Document list must not contain duplicates" };
        }

        const vendor = await getGemVendorById({ id: vendorId });
        if (!vendor) {
            set.status = 404;
            return { error: "Vendor not found" };
        }

        const mediaDir = String(Bun.env.DIRECTORY_MEDIA || "").trim();
        if (!mediaDir) {
            set.status = 500;
            return { error: "Media directory is not configured" };
        }

        const inputPaths = [];
        for (const documentId of documentIds) {
            const document = await getGemVendorDocumentById({ id: documentId });
            if (!document || Number(document.vendor_id) !== vendorId) {
                set.status = 400;
                return { error: `Document ${documentId} does not belong to this vendor` };
            }

            const media = await getMediaById({ id: document.media_id });
            if (!media?.file) {
                set.status = 400;
                return { error: `File missing for document ${documentId}` };
            }

            const diskPath = join(mediaDir, media.file);
            try {
                await access(diskPath);
            } catch {
                set.status = 400;
                return { error: `File missing for document ${documentId}` };
            }

            if (!(await fileHasPdfMagic(diskPath))) {
                set.status = 400;
                return { error: `Document ${documentId} is not a PDF` };
            }

            inputPaths.push(diskPath);
        }

        workDir = await mkdtemp(join(tmpdir(), "gem-vendor-merge-"));
        const outPath = join(workDir, "merged.pdf");
        const { code, stderr } = await spawnCapture("pdfunite", [...inputPaths, outPath]);
        if (code !== 0) {
            logger.error(`pdfunite failed: ${stderr.trim() || code}`);
            set.status = 500;
            return { error: "Failed to merge PDFs" };
        }

        const pdf = await readFile(outPath);
        const safeName = String(vendor.name || "vendor")
            .replace(/[^a-zA-Z0-9._-]+/g, "_")
            .slice(0, 40);
        set.headers["Content-Type"] = "application/pdf";
        set.headers["Content-Disposition"] =
            `attachment; filename="${safeName || "vendor"}-documents.pdf"`;
        set.status = 200;
        return pdf;
    } catch (error) {
        logger.error(`mergeGemVendorDocuments failed: ${error?.message || error}`);
        if (error?.stack) logger.error(error.stack);
        set.status = 500;
        return { error: error?.message || "Failed to merge PDFs" };
    } finally {
        if (workDir) {
            await rm(workDir, { recursive: true, force: true }).catch(() => {});
        }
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
