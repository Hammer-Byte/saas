import { filer, logger, CONSTANTS } from "@hammerbyte/utils";
import { S3Client } from "bun";

const { ACCUMULATORS } = CONSTANTS.SAAS;

let client = null;

const bucketizer = {
    async init() {
        const config = {
            accessKeyId: Bun.env.CONTABO_STORAGE_ACCESS_KEY,
            secretAccessKey: Bun.env.CONTABO_STORAGE_SECRET_KEY,
            tenant: Bun.env.CONTABO_TENANT,
            bucket: Bun.env.CONTABO_BUCKET_NAME,
            endpoint: Bun.env.CONTABO_BUCKET_REGION_URL,
        };
        if (Object.values(config).some((value) => !value)) {
            throw new Error("Contabo Connector is not configured");
        }

        client = new S3Client(config);
        if (!(await client.file("healthcheck").exists())) {
            logger.error("Contabo Connector healthcheck failed: healthcheck file not found");
            return;
        }
        logger.success("Bucketizer Ready");
    },

    isReady() {
        return client !== null;
    },

    async exists({ file }) {
        return await client.file(file).exists();
    },

    async size({ file }) {
        return await client.size(file);
    },

    get({ file, accumulator = ACCUMULATORS.PRIVATE }) {
        return accumulator === ACCUMULATORS.PRIVATE
            ? client.file(file).presign({ expiresIn: 3600 })
            : `${Bun.env.CONTABO_BUCKET_REGION_URL}/${Bun.env.CONTABO_TENANT}:${Bun.env.CONTABO_BUCKET_NAME}/${file}`;
    },

    put({ file, accumulator = ACCUMULATORS.PRIVATE }) {
        return client.file(file).presign({
            expiresIn: 3600,
            method: "PUT",
            type: filer.getContentTypeByFileName(file),
            acl: accumulator,
        });
    },
};

export default bucketizer;
