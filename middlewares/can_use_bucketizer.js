import { CONSTANTS, logger } from "@hammerbyte/utils";
import { ERRORS } from "../constants.js";
import { canApplicationUseService } from "../db/application_services.js";
import { getServiceByTitle } from "../db/services.js";

export default async function canUseBucketizer({ application, set }) {
    const service = await getServiceByTitle({ title: CONSTANTS.SAAS.SERVICES.BUCKETIZER });
    const applicationService =
        application && service
            ? await canApplicationUseService({ application_id: application.id, service_id: service.id })
            : null;

    if (!applicationService) {
        logger.error(`${CONSTANTS.SAAS.SERVICES.BUCKETIZER} Service Request Rejected`);
        set.status = 401;
        return { error: ERRORS.UNAUTHORIZED };
    }

    application.service = applicationService;
    logger.info(`${CONSTANTS.SAAS.SERVICES.BUCKETIZER} Service Requested verified For ${application.title} `);
}
