import { logger } from "@hammerbyte/utils";
import { AUTHORITIES } from "../constants.js";
import { getCustomerProjectById } from "../db/customer_projects.js";
import { createServerDataerRun } from "../db/server_dataer_runs.js";
import { createServerDberRun } from "../db/server_dber_runs.js";
import { createServerMetric, getLatestServerMetricByServerId } from "../db/server_metrics.js";
import { createServerPing } from "../db/server_pings.js";
import {
    getAllServerViewersByServerId,
    getAllServerViewersByServerIds,
    replaceServerViewers,
    userCanViewServer,
} from "../db/server_viewers.js";
import {
    createServer,
    deleteServerById,
    getActiveServersForViewer,
    getAllServers,
    getServerById,
    getServerByMappedTag,
    getServerByUnmappedOtp,
    markServerTagMappedById,
    unmapServerTagById,
    updateServerAlertConfigById,
    updateServerById,
    updateServerUtilityCredentialsById,
} from "../db/servers.js";
import { getAllUsers } from "../db/users.js";
import { hasAuthority } from "../libs/app_page.js";
import {
    evaluateDataerAlerts,
    evaluateDberAlerts,
    evaluateMetricerAlerts,
    notifyServerActiveTransition,
} from "../libs/server_alert_notify.js";
import { parseAlertConfig } from "../libs/server_alerts.js";
import { parseServersBasicCredentials } from "../libs/servers_basic_credentials.js";
import { generateOTP } from "../libs/utils.js";
import { getCurrentUser } from "./authentication.js";

export function canUseServers(currentUser) {
    if (!currentUser?.id) {
        return false;
    }
    if (currentUser.super_admin) {
        return true;
    }
    return hasAuthority(currentUser.authorities, AUTHORITIES.USE_PAGE_SERVERS);
}

/** Advanced inventory controls (create/edit/delete/map/viewers/active) — super_admin only. */
export function canAdvanceServers(currentUser) {
    return Boolean(currentUser?.id && currentUser.super_admin);
}

export function canAddServer(currentUser) {
    return canAdvanceServers(currentUser);
}

export function canManageServers(currentUser) {
    return canAdvanceServers(currentUser);
}

export function canManageServerMapping(currentUser) {
    return canAdvanceServers(currentUser);
}

export async function userCanAccessServerDetail({ currentUser, server }) {
    if (!currentUser?.id || !server) {
        return false;
    }
    if (currentUser.super_admin) {
        return true;
    }
    if (!server.active) {
        return false;
    }
    if (!canUseServers(currentUser)) {
        return false;
    }
    return userCanViewServer({ server_id: server.id, user_id: currentUser.id });
}

export async function userCanConfigureServerAlerts({ currentUser, server }) {
    if (!currentUser?.id || !server?.active) {
        return false;
    }
    if (currentUser.super_admin) {
        return true;
    }
    if (!canUseServers(currentUser)) {
        return false;
    }
    return userCanViewServer({ server_id: server.id, user_id: currentUser.id });
}

export async function getServersForUser(currentUser) {
    if (!currentUser?.id) {
        return [];
    }
    if (currentUser.super_admin) {
        return getAllServers();
    }
    return getActiveServersForViewer({ user_id: currentUser.id });
}

export async function getLoginActiveUsersForViewerPicker() {
    const users = await getAllUsers();
    return users
        .filter((user) => user.login_active)
        .map((user) => ({
            id: user.id,
            full_name: user.full_name,
            email: user.email,
        }));
}

async function attachViewersToServers(servers) {
    const list = Array.isArray(servers) ? servers : [];
    const rows = await getAllServerViewersByServerIds({
        server_ids: list.map((server) => server.id),
    });
    return list.map((server) => {
        const viewers = rows.filter((row) => Number(row.server_id) === Number(server.id));
        return {
            ...server,
            viewer_user_ids: viewers.map((row) => Number(row.user_id)),
            viewers,
        };
    });
}

async function requireServerAuthority({ cookie, set, allowed }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized", currentUser: null };
    }
    if (!allowed(currentUser)) {
        set.status = 403;
        return { error: "You do not have permission for this action", currentUser };
    }
    return { currentUser };
}

function normalizeViewerUserIds(value) {
    if (!Array.isArray(value)) {
        return [];
    }
    return [...new Set(value.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))];
}

async function allocateServerOtp() {
    for (let attempt = 0; attempt < 20; attempt += 1) {
        const otp = generateOTP();
        const existingServer = await getServerByUnmappedOtp({ otp });
        if (!existingServer) {
            return otp;
        }
    }
    return null;
}

async function resolveProjectId({ project_id, set }) {
    if (project_id == null) {
        return { projectId: null };
    }

    const existingProject = await getCustomerProjectById({ id: project_id });
    if (!existingProject) {
        set.status = 404;
        return { error: "Project not found" };
    }

    return { projectId: existingProject.id };
}

function asNullableString(value, maxLength = null) {
    if (value == null) {
        return null;
    }
    const text = String(value).trim();
    if (!text) {
        return null;
    }
    if (maxLength != null) {
        return text.slice(0, maxLength);
    }
    return text;
}

function asNullableNumber(value) {
    if (value == null || value === "") {
        return null;
    }
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function asNullableBoolean(value) {
    if (value == null) {
        return null;
    }
    return Boolean(value);
}

function asStringNameList(value) {
    if (!Array.isArray(value)) {
        return [];
    }
    return value.map((item) => String(item || "").trim()).filter(Boolean);
}

/** Prefer this-event DB names, then job databases[], then legacy fromDatabase/toDatabase. */
function resolveDberDatabaseColumns(body) {
    const legacyFrom = asNullableString(body.fromDatabase, 256);
    const legacyTo = asNullableString(body.toDatabase, 256);
    const eventNames = [
        ...new Set([
            ...asStringNameList(body.failedDatabases),
            ...asStringNameList(body.succeededDatabases),
        ]),
    ];
    const jobNames = asStringNameList(body.databases);
    const label =
        eventNames.length > 0
            ? eventNames.join(", ")
            : jobNames.length > 0
              ? jobNames.join(", ")
              : null;
    const clipped = label ? label.slice(0, 256) : null;
    return {
        from_database: legacyFrom || clipped,
        to_database: legacyTo || (body.importToTarget ? clipped : null),
    };
}

async function resolveMappedServerFromTag({ body, set }) {
    const tag = asNullableString(body.TAG);
    if (!tag) {
        set.status = 401;
        return { error: "TAG is required" };
    }

    const mappedServer = await getServerByMappedTag({ tag });
    if (!mappedServer) {
        set.status = 401;
        return { error: "Invalid or unmapped TAG" };
    }
    if (!mappedServer.active) {
        set.status = 403;
        return { error: "Server monitoring is disabled" };
    }

    return { mappedServer };
}

async function captureUtilityCredentials({ serverId, headers }) {
    const credentials = parseServersBasicCredentials(headers);
    if (!serverId || !credentials) {
        return;
    }
    await updateServerUtilityCredentialsById({
        id: serverId,
        utility_username: credentials.username || null,
        utility_password: credentials.password || null,
    });
}

async function handleCreateTag({ body, headers, set }) {
    const otp = String(body.otp || "").trim();
    if (!/^\d{4}$/.test(otp)) {
        set.status = 401;
        return { error: "Invalid OTP" };
    }

    const existingServer = await getServerByUnmappedOtp({ otp });
    if (!existingServer) {
        set.status = 401;
        return { error: "No unmapped server found for this OTP" };
    }
    if (!existingServer.active) {
        set.status = 403;
        return { error: "Server monitoring is disabled" };
    }

    await markServerTagMappedById({ id: existingServer.id });
    await captureUtilityCredentials({ serverId: existingServer.id, headers });

    set.status = 201;
    return { tag_id: existingServer.tag };
}

async function handlePinger({ body, headers, set }) {
    const tagResult = await resolveMappedServerFromTag({ body, set });
    if (tagResult.error) {
        return { error: tagResult.error };
    }

    await createServerPing({
        server_id: tagResult.mappedServer.id,
        client_timestamp: asNullableString(body.timestamp, 64),
        payload: JSON.stringify(body),
    });
    await captureUtilityCredentials({ serverId: tagResult.mappedServer.id, headers });

    set.status = 201;
    return { ok: true };
}

async function handleMetricer({ body, headers, set }) {
    const tagResult = await resolveMappedServerFromTag({ body, set });
    if (tagResult.error) {
        return { error: tagResult.error };
    }

    await createServerMetric({
        server_id: tagResult.mappedServer.id,
        client_timestamp: asNullableString(body.timestamp, 64),
        payload: JSON.stringify(body),
    });

    // Fresh row picks up latest alert_config/state for cooldown stamps.
    const server = (await getServerById({ id: tagResult.mappedServer.id })) || tagResult.mappedServer;
    await evaluateMetricerAlerts({ server, payload: body });
    await captureUtilityCredentials({ serverId: tagResult.mappedServer.id, headers });

    set.status = 201;
    return { ok: true };
}

async function handleDataer({ body, headers, set }) {
    const tagResult = await resolveMappedServerFromTag({ body, set });
    if (tagResult.error) {
        return { error: tagResult.error };
    }

    await createServerDataerRun({
        server_id: tagResult.mappedServer.id,
        host: asNullableString(body.host, 256),
        remote: asNullableString(body.remote, 512),
        local_path: asNullableString(body.local, 512),
        interval_seconds: asNullableNumber(body.intervalSeconds),
        success: asNullableBoolean(body.success),
        result: asNullableString(body.result, 512),
        duration_seconds: asNullableNumber(body.durationSeconds),
        finished_at: asNullableString(body.finishedAt, 64),
        detail: asNullableString(body.detail),
        client_timestamp: asNullableString(body.timestamp, 64),
        payload: JSON.stringify(body),
    });

    const server = (await getServerById({ id: tagResult.mappedServer.id })) || tagResult.mappedServer;
    await evaluateDataerAlerts({ server, body });
    await captureUtilityCredentials({ serverId: tagResult.mappedServer.id, headers });

    set.status = 201;
    return { ok: true };
}

async function handleDber({ body, headers, set }) {
    const tagResult = await resolveMappedServerFromTag({ body, set });
    if (tagResult.error) {
        return { error: tagResult.error };
    }

    const databaseColumns = resolveDberDatabaseColumns(body);

    await createServerDberRun({
        server_id: tagResult.mappedServer.id,
        from_host: asNullableString(body.fromHost, 256),
        from_database: databaseColumns.from_database,
        to_host: asNullableString(body.toHost, 256),
        to_database: databaseColumns.to_database,
        interval_seconds: asNullableNumber(body.intervalSeconds),
        success: asNullableBoolean(body.success),
        result: asNullableString(body.result, 512),
        duration_seconds: asNullableNumber(body.durationSeconds),
        finished_at: asNullableString(body.finishedAt, 64),
        bacpac_path: asNullableString(body.bacpacPath, 1024),
        detail: asNullableString(body.detail),
        client_timestamp: asNullableString(body.timestamp, 64),
        payload: JSON.stringify(body),
    });

    const server = (await getServerById({ id: tagResult.mappedServer.id })) || tagResult.mappedServer;
    await evaluateDberAlerts({ server, body });
    await captureUtilityCredentials({ serverId: tagResult.mappedServer.id, headers });

    set.status = 201;
    return { ok: true };
}

export async function addServer({ body, cookie, set }) {
    const gate = await requireServerAuthority({
        cookie,
        set,
        allowed: canAdvanceServers,
    });
    if (gate.error) {
        return { error: gate.error };
    }

    const projectResult = await resolveProjectId({
        project_id: body.project_id ?? null,
        set,
    });
    if (projectResult.error) {
        return { error: projectResult.error };
    }

    const otp = await allocateServerOtp();
    if (!otp) {
        set.status = 500;
        return { error: "Could not allocate a unique OTP" };
    }

    const notes =
        body.notes == null || String(body.notes).trim() === ""
            ? null
            : String(body.notes).trim();

    const id = await createServer({
        name: body.name.trim(),
        location: body.location.trim(),
        project_id: projectResult.projectId,
        notes,
        tag: crypto.randomUUID(),
        otp,
        active: body.active === false ? false : undefined,
    });

    if (!id) {
        set.status = 500;
        return { error: "Failed to create server" };
    }

    await replaceServerViewers({
        server_id: id,
        user_ids: normalizeViewerUserIds(body.viewer_user_ids),
    });

    const server = await getServerById({ id });
    const viewers = await getAllServerViewersByServerId({ server_id: id });
    set.status = 201;
    return {
        message: "Server created",
        server: {
            ...server,
            viewer_user_ids: viewers.map((row) => Number(row.user_id)),
            viewers,
        },
    };
}

export async function updateServer({ body, cookie, set }) {
    const gate = await requireServerAuthority({
        cookie,
        set,
        allowed: canAdvanceServers,
    });
    if (gate.error) {
        return { error: gate.error };
    }

    const existingServer = await getServerById({ id: body.id });
    if (!existingServer) {
        set.status = 404;
        return { error: "Server not found" };
    }

    const projectResult = await resolveProjectId({
        project_id: body.project_id ?? null,
        set,
    });
    if (projectResult.error) {
        return { error: projectResult.error };
    }

    const notes =
        body.notes == null || String(body.notes).trim() === ""
            ? null
            : String(body.notes).trim();
    const nextActive = Boolean(body.active);
    const wasActive = Boolean(existingServer.active);

    await updateServerById({
        id: body.id,
        name: body.name.trim(),
        location: body.location.trim(),
        project_id: projectResult.projectId,
        notes,
        active: nextActive,
    });

    if (Object.prototype.hasOwnProperty.call(body, "viewer_user_ids")) {
        await replaceServerViewers({
            server_id: body.id,
            user_ids: normalizeViewerUserIds(body.viewer_user_ids),
        });
    }

    const server = await getServerById({ id: body.id });

    if (wasActive !== nextActive && server) {
        try {
            await notifyServerActiveTransition({
                server,
                active: nextActive,
            });
        } catch (error) {
            logger.error(`updateServer active transition notify: ${error}`);
        }
    }

    const viewers = await getAllServerViewersByServerId({ server_id: body.id });
    set.status = 200;
    return {
        message: "Server updated",
        server: {
            ...server,
            viewer_user_ids: viewers.map((row) => Number(row.user_id)),
            viewers,
        },
    };
}

export async function deleteServer({ params, cookie, set }) {
    const gate = await requireServerAuthority({
        cookie,
        set,
        allowed: canAdvanceServers,
    });
    if (gate.error) {
        return { error: gate.error };
    }

    const existingServer = await getServerById({ id: params.id });
    if (!existingServer) {
        set.status = 404;
        return { error: "Server not found" };
    }

    await deleteServerById({ id: params.id });
    set.status = 204;
}

export async function unmapServerTag({ params, cookie, set }) {
    const gate = await requireServerAuthority({
        cookie,
        set,
        allowed: canAdvanceServers,
    });
    if (gate.error) {
        return { error: gate.error };
    }

    const id = Number(params.id);
    const existingServer = await getServerById({ id });
    if (!existingServer) {
        set.status = 404;
        return { error: "Server not found" };
    }
    if (!existingServer.tag_mapped) {
        set.status = 200;
        return { message: "Tag already unmapped", server: existingServer };
    }

    await unmapServerTagById({ id });
    const server = await getServerById({ id });
    set.status = 200;
    return { message: "Tag unmapped", server };
}

export async function mapServerTag({ params, cookie, set }) {
    const gate = await requireServerAuthority({
        cookie,
        set,
        allowed: canAdvanceServers,
    });
    if (gate.error) {
        return { error: gate.error };
    }

    const id = Number(params.id);
    const existingServer = await getServerById({ id });
    if (!existingServer) {
        set.status = 404;
        return { error: "Server not found" };
    }
    if (existingServer.tag_mapped) {
        set.status = 200;
        return { message: "Tag already mapped", server: existingServer };
    }

    await markServerTagMappedById({ id });
    const server = await getServerById({ id });
    set.status = 200;
    return { message: "Tag mapped", server };
}

export async function updateServerAlerts({ params, body, cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized" };
    }

    const id = Number(params.id);
    const existingServer = await getServerById({ id });
    if (!existingServer) {
        set.status = 404;
        return { error: "Server not found" };
    }

    if (!(await userCanConfigureServerAlerts({ currentUser, server: existingServer }))) {
        set.status = 403;
        return { error: "You do not have permission for this action" };
    }

    const alert_config = parseAlertConfig(body?.alert_config ?? body);
    await updateServerAlertConfigById({ id, alert_config });
    const server = await getServerById({ id });

    // Re-check latest stored sample so Metricer can fire without waiting for next ingest.
    try {
        const latestMetric = await getLatestServerMetricByServerId({ server_id: id });
        if (latestMetric?.payload && server?.active) {
            let payload = latestMetric.payload;
            if (typeof payload === "string") {
                payload = JSON.parse(payload);
            }
            if (payload && typeof payload === "object") {
                await evaluateMetricerAlerts({ server, payload });
            }
        }
    } catch (error) {
        logger.error(`updateServerAlerts metric re-eval: ${error}`);
    }

    set.status = 200;
    return {
        message: "Alert settings saved",
        alert_config: parseAlertConfig(server?.alert_config),
    };
}

export { attachViewersToServers };

export async function handleServerRequest({ body, headers, set }) {
    const type = String(body?.TYPE || "").trim();

    if (type === "CREATE_TAG") {
        return handleCreateTag({ body, headers, set });
    }
    if (type === "PINGER") {
        return handlePinger({ body, headers, set });
    }
    if (type === "Metricer") {
        return handleMetricer({ body, headers, set });
    }
    if (type === "Dataer") {
        return handleDataer({ body, headers, set });
    }
    if (type === "DBer") {
        return handleDber({ body, headers, set });
    }

    set.status = 401;
    return { error: "Unsupported request type" };
}
