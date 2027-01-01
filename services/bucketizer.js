import { filer, logger } from "@hammerbyte/utils";
import bucketizer from "../libs/bucketizer.js";
import {
    createFile,
    getAllFilesWithSizeZeroByApplicationServiceId,
    updateFileSizeById,
} from "../db/files.js";

const STORAGE_UNAVAILABLE = "Storage is not available";

export async function addBucketizedFile({ directory, body, set }) {
    if (!bucketizer.isReady()) {
        set.status = 503;
        return { error: STORAGE_UNAVAILABLE };
    }

    const extension = filer.getExtensionByFileName(body.file);
    const file = extension
        ? `${filer.generateRandomFileName()}.${extension}`
        : filer.generateRandomFileName();

    // Without a record the upload would never be billed, so hand out no URLs.
    if (!(await createFile({ application_service_id: directory, file }))) {
        set.status = 500;
        return { error: "Could not register the file" };
    }

    set.status = 201;
    return {
        file,
        urls: {
            get: bucketizer.get({ file: `${directory}/${file}`, accumulator: body.accumulator }),
            put: bucketizer.put({ file: `${directory}/${file}`, accumulator: body.accumulator }),
        },
    };
}

export async function getBucketizedFile({ directory, params, query, set }) {
    if (!bucketizer.isReady()) {
        set.status = 503;
        return { error: STORAGE_UNAVAILABLE };
    }

    return {
        get: bucketizer.get({
            file: `${directory}/${params.file}`,
            accumulator: query.accumulator,
        }),
    };
}

export async function updateFileSizesByApplicationServiceId({ application_service_id }) {
    if (!bucketizer.isReady()) {
        logger.error("updateFileSizesByApplicationServiceId: storage is not available, sizes not refreshed");
        return;
    }

    const files = await getAllFilesWithSizeZeroByApplicationServiceId({ application_service_id });

    await Promise.all(
        files.map(async (pendingFile) => {
            const bucketFile = `${pendingFile.application_service_id}/${pendingFile.file}`;

            try {
                if (!(await bucketizer.exists({ file: bucketFile }))) {
                    return;
                }

                const sizeInBytes = await bucketizer.size({ file: bucketFile });
                await updateFileSizeById({ id: pendingFile.id, size: sizeInBytes / 1024 ** 2 });
            } catch (error) {
                logger.error(`updateFileSizesByApplicationServiceId: ${bucketFile} — ${error}`);
            }
        }),
    );
}
