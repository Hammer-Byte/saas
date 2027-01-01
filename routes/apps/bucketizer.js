import { t } from "elysia";
import { CONSTANTS } from "@hammerbyte/utils";
import { addBucketizedFile, getBucketizedFile } from "../../services/bucketizer.js";
import { ERRORS } from "../../constants.js";

const { SERVICES, ACCUMULATORS } = CONSTANTS.SAAS;

export default function (app) {
    return app
        .post("/", ({ application, body, set }) =>
            addBucketizedFile({ directory: application.service.id, body, set }), {
            body: t.Object({
                file: t.String({ error: ERRORS.FILE_REQUIRED }),
                accumulator: t.Union(
                    [t.Literal(ACCUMULATORS.PRIVATE), t.Literal(ACCUMULATORS.PUBLIC)],
                    { error: ERRORS.ACCUMULATOR_REQUIRED },
                ),
            }),
            detail: {
                tags: [SERVICES.BUCKETIZER],
                summary: "Create presigned URLs for upload",
                description: "Returns presigned GET and PUT URLs for a generated object key.",
            },
        })
        .get("/:file", ({ application, params, query, set }) =>
            getBucketizedFile({ directory: application.service.id, params, query, set }), {
            params: t.Object({
                file: t.String({ pattern: "^[A-Za-z0-9._-]+$", error: ERRORS.FILE_REQUIRED }),
            }),
            query: t.Object({
                accumulator: t.Union(
                    [t.Literal(ACCUMULATORS.PRIVATE), t.Literal(ACCUMULATORS.PUBLIC)],
                    { error: ERRORS.ACCUMULATOR_REQUIRED },
                ),
            }),
            detail: {
                tags: [SERVICES.BUCKETIZER],
                summary: "Get URL for an object",
                description: "Returns a GET URL for `file` using the given `accumulator` visibility.",
            },
        });
}
