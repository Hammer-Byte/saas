import { join } from "node:path";
import { unlink } from "node:fs/promises";
import { filer, logger } from "@hammerbyte/utils";
import { createMedia, deleteMediaById } from "../db/media.js";
import {
    createExpense,
    deleteExpenseById,
    getExpenseById,
    updateExpenseById,
} from "../db/expenses.js";

function parseTruthy(value) {
    if (value === true || value === 1) return true;
    const text = String(value ?? "")
        .trim()
        .toLowerCase();
    return text === "1" || text === "true" || text === "on" || text === "yes";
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

async function removeMediaFile(fileName) {
    if (!fileName) return;
    try {
        await unlink(join(Bun.env.DIRECTORY_MEDIA, fileName));
    } catch (error) {
        logger.error(`removeMediaFile unlink: ${error}`);
    }
}

function parseExpenseFields(body) {
    return {
        title: String(body.title || "").trim(),
        description: String(body.description || "").trim() || null,
        amount: Number(body.amount),
        expense_date: String(body.expense_date || "").trim(),
        loaned: parseTruthy(body.loaned),
        non_gst_purchase: parseTruthy(body.non_gst_purchase),
    };
}

export async function addExpense({ body, set }) {
    const fields = parseExpenseFields(body);
    const uploadedFile = body.file;

    if (!fields.title || !fields.expense_date || !Number.isFinite(fields.amount)) {
        set.status = 400;
        return { error: "Please fill in title, amount, and date." };
    }

    if (!fields.non_gst_purchase && !uploadedFile) {
        set.status = 400;
        return { error: "Purchase invoice is required unless this is a Non GST purchase." };
    }

    let mediaId = null;
    let storedFile = null;

    try {
        if (uploadedFile) {
            storedFile = await storeUploadedFile(uploadedFile);
            mediaId = await createMedia({ name: storedFile.name, file: storedFile.file });
            if (!mediaId) {
                await removeMediaFile(storedFile.file);
                set.status = 400;
                return { error: "Failed to store purchase invoice." };
            }
        }

        const id = await createExpense({
            ...fields,
            media_id: mediaId,
        });

        if (!id) {
            if (mediaId) {
                await removeMediaFile(storedFile?.file);
                await deleteMediaById({ id: mediaId });
            }
            set.status = 400;
            return { error: "Failed to create expense." };
        }

        const expense = await getExpenseById({ id });
        set.status = 201;
        return { message: "Expense created", expense };
    } catch (error) {
        logger.error(`addExpense failed: ${error?.message || error}`);
        if (storedFile?.file) {
            await removeMediaFile(storedFile.file);
        }
        if (mediaId) {
            await deleteMediaById({ id: mediaId });
        }
        set.status = 500;
        return { error: error?.message || "Failed to create expense." };
    }
}

export async function updateExpense({ body, set }) {
    const id = Number(body.id);
    const existingExpense = await getExpenseById({ id });
    if (!existingExpense) {
        set.status = 404;
        return { error: "Expense not found" };
    }

    const fields = parseExpenseFields(body);
    const uploadedFile = body.file;

    if (!fields.title || !fields.expense_date || !Number.isFinite(fields.amount)) {
        set.status = 400;
        return { error: "Please fill in title, amount, and date." };
    }

    let mediaId = existingExpense.media_id || null;
    let storedFile = null;
    let previousMediaId = null;

    if (!fields.non_gst_purchase && !uploadedFile && !mediaId) {
        set.status = 400;
        return { error: "Purchase invoice is required unless this is a Non GST purchase." };
    }

    try {
        if (uploadedFile) {
            storedFile = await storeUploadedFile(uploadedFile);
            const newMediaId = await createMedia({ name: storedFile.name, file: storedFile.file });
            if (!newMediaId) {
                await removeMediaFile(storedFile.file);
                set.status = 400;
                return { error: "Failed to store purchase invoice." };
            }
            previousMediaId = mediaId;
            mediaId = newMediaId;
        }

        await updateExpenseById({
            id,
            ...fields,
            media_id: mediaId,
        });

        if (previousMediaId && previousMediaId !== mediaId) {
            // Keep old media row; download ACL still works via remaining refs.
            // Prefer leaving orphan cleanup out of scope.
        }

        const expense = await getExpenseById({ id });
        set.status = 200;
        return { message: "Expense updated", expense };
    } catch (error) {
        logger.error(`updateExpense failed: ${error?.message || error}`);
        if (storedFile?.file) {
            await removeMediaFile(storedFile.file);
        }
        set.status = 500;
        return { error: error?.message || "Failed to update expense." };
    }
}

export async function deleteExpense({ params, set }) {
    const existingExpense = await getExpenseById({ id: params.id });
    if (!existingExpense) {
        set.status = 404;
        return { error: "Expense not found" };
    }

    await deleteExpenseById({ id: params.id });
    set.status = 204;
}
