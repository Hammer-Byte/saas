import {
    ERRORS,
    USER_LOGIN_EMAILS,
    USER_LOGIN_METHODS,
    USER_PHONE_PATTERN,
    USER_PROFESSIONAL_EMAIL_DOMAIN,
} from "../constants.js";
import {
    createUser,
    deleteUserById,
    getUserByEmail,
    getUserByPersonalEmail,
    getUserById,
    updateUserById,
    updateUserLoginActiveById,
} from "../db/users.js";
import { deactivateUserAuthenticationTokensByUserId } from "../db/user_authentication_tokens.js";
import { getCustomerProjectById } from "../db/customer_projects.js";
import {
    deleteUserProjectHourlyRate,
    getUserProjectHourlyRate,
    getUserProjectHourlyRatesByUserId,
    upsertUserProjectHourlyRate,
} from "../db/user_project_hourly_rates.js";

const LOGIN_METHOD_VALUES = new Set(Object.values(USER_LOGIN_METHODS));
const LOGIN_EMAIL_VALUES = new Set(Object.values(USER_LOGIN_EMAILS));
const PHONE_PATTERN = new RegExp(USER_PHONE_PATTERN);

function sanitizeUser(user) {
    if (!user) return null;
    const { password_hash, ...safeUser } = user;
    return safeUser;
}

function normalizeLoginMethod(value) {
    const method = String(value || USER_LOGIN_METHODS.OTP).trim().toLowerCase();
    return LOGIN_METHOD_VALUES.has(method) ? method : null;
}

function normalizeLoginEmail(value) {
    const loginEmail = String(value || USER_LOGIN_EMAILS.PROFESSIONAL).trim().toLowerCase();
    return LOGIN_EMAIL_VALUES.has(loginEmail) ? loginEmail : null;
}

function passwordRequiredForMethod(loginMethod) {
    return (
        loginMethod === USER_LOGIN_METHODS.PASSWORD ||
        loginMethod === USER_LOGIN_METHODS.BOTH
    );
}

function normalizeHourlyRate(value) {
    if (value == null || value === "") {
        return { rate: null };
    }
    const rate = Number(value);
    if (!Number.isFinite(rate) || rate < 0) {
        return { error: "Hourly rate must be a non-negative number" };
    }
    return { rate: Math.round(rate * 100) / 100 };
}

function normalizeProfessionalEmail(value) {
    const email = String(value || "").trim().toLowerCase();
    if (!email || email.length > 48) {
        return { error: "Valid professional email is required (max 48 characters)" };
    }
    if (!email.endsWith(USER_PROFESSIONAL_EMAIL_DOMAIN)) {
        return { error: ERRORS.PROFESSIONAL_EMAIL_DOMAIN };
    }
    return { email };
}

function normalizePersonalEmail(value) {
    const email = String(value || "").trim().toLowerCase();
    if (!email || email.length > 128) {
        return { error: ERRORS.PERSONAL_EMAIL_REQUIRED };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { error: ERRORS.EMAIL_INVALID };
    }
    return { email };
}

function normalizePhone(value) {
    const phone = String(value || "").trim();
    if (!phone) {
        return { error: ERRORS.PHONE_REQUIRED };
    }
    if (!PHONE_PATTERN.test(phone)) {
        return { error: ERRORS.PHONE_REQUIRED };
    }
    return { phone };
}

export async function createUserFromInput({
    full_name,
    email,
    personal_email,
    phone,
    login_method,
    login_email,
    password,
    hourly_rate,
}) {
    const professionalEmailResult = normalizeProfessionalEmail(email);
    if (professionalEmailResult.error) {
        return { status: 400, error: professionalEmailResult.error };
    }

    const existingUser = await getUserByEmail({ email: professionalEmailResult.email });
    if (existingUser) {
        return { status: 409, error: "A user with this email already exists" };
    }

    const loginMethod = normalizeLoginMethod(login_method);
    if (!loginMethod) {
        return { status: 400, error: "Invalid login method" };
    }

    const loginEmail = normalizeLoginEmail(login_email);
    if (!loginEmail) {
        return { status: 400, error: ERRORS.LOGIN_EMAIL_INVALID };
    }

    const passwordValue = String(password || "").trim();
    let passwordHash = null;

    if (passwordRequiredForMethod(loginMethod)) {
        if (passwordValue.length < 8) {
            return { status: 400, error: "Password must be at least 8 characters" };
        }
        passwordHash = await Bun.password.hash(passwordValue);
    }

    const personalEmailResult = normalizePersonalEmail(personal_email);
    if (personalEmailResult.error) {
        return { status: 400, error: personalEmailResult.error };
    }

    const personalEmailOwner = await getUserByPersonalEmail({
        personal_email: personalEmailResult.email,
    });
    if (personalEmailOwner) {
        return { status: 409, error: ERRORS.PERSONAL_EMAIL_IN_USE };
    }

    const phoneResult = normalizePhone(phone);
    if (phoneResult.error) {
        return { status: 400, error: phoneResult.error };
    }
    const hourlyRateResult = normalizeHourlyRate(hourly_rate);
    if (hourlyRateResult.error) {
        return { status: 400, error: hourlyRateResult.error };
    }

    const normalizedFullName = String(full_name || "").trim();
    if (!normalizedFullName) {
        return { status: 400, error: "Full name is required" };
    }

    const id = await createUser({
        full_name: normalizedFullName,
        email: professionalEmailResult.email,
        personal_email: personalEmailResult.email,
        phone: phoneResult.phone,
        login_method: loginMethod,
        login_email: loginEmail,
        password_hash: passwordHash,
        hourly_rate: hourlyRateResult.rate,
    });
    if (!id) {
        return { status: 400, error: "Failed to create user" };
    }

    return {
        status: 201,
        user: sanitizeUser(await getUserById({ id })),
    };
}

export async function addUser({ body, set }) {
    const result = await createUserFromInput({
        full_name: body.full_name,
        email: body.email,
        personal_email: body.personal_email,
        phone: body.phone,
        login_method: body.login_method,
        login_email: body.login_email,
        password: body.password,
        hourly_rate: body.hourly_rate,
    });

    if (result.error) {
        set.status = result.status;
        return { error: result.error };
    }

    set.status = 201;
    return { message: "User created", user: result.user };
}

export async function updateUser({ body, set }) {
    const existingUser = await getUserById({ id: body.id });
    if (!existingUser) {
        set.status = 404;
        return { error: "User not found" };
    }

    const professionalEmailResult = normalizeProfessionalEmail(body.email);
    if (professionalEmailResult.error) {
        set.status = 400;
        return { error: professionalEmailResult.error };
    }

    const emailOwner = await getUserByEmail({ email: professionalEmailResult.email });
    if (emailOwner && emailOwner.id !== body.id) {
        set.status = 409;
        return { error: "A user with this email already exists" };
    }

    const loginMethod = normalizeLoginMethod(body.login_method);
    if (!loginMethod) {
        set.status = 400;
        return { error: "Invalid login method" };
    }

    const loginEmail = normalizeLoginEmail(body.login_email);
    if (!loginEmail) {
        set.status = 400;
        return { error: ERRORS.LOGIN_EMAIL_INVALID };
    }

    const password = String(body.password || "").trim();
    const passwordProvided = password.length > 0;
    let passwordHash = existingUser.password_hash || null;
    let updatePassword = false;

    if (passwordProvided) {
        if (password.length < 8) {
            set.status = 400;
            return { error: "Password must be at least 8 characters" };
        }
        passwordHash = await Bun.password.hash(password);
        updatePassword = true;
    }

    if (passwordRequiredForMethod(loginMethod) && !passwordHash) {
        set.status = 400;
        return { error: ERRORS.PASSWORD_REQUIRED };
    }

    if (loginMethod === USER_LOGIN_METHODS.OTP && passwordHash) {
        passwordHash = null;
        updatePassword = true;
    }

    const personalEmailResult = normalizePersonalEmail(body.personal_email);
    if (personalEmailResult.error) {
        set.status = 400;
        return { error: personalEmailResult.error };
    }

    const personalEmailOwner = await getUserByPersonalEmail({
        personal_email: personalEmailResult.email,
    });
    if (personalEmailOwner && personalEmailOwner.id !== existingUser.id) {
        set.status = 409;
        return { error: ERRORS.PERSONAL_EMAIL_IN_USE };
    }

    const phoneResult = normalizePhone(body.phone);
    if (phoneResult.error) {
        set.status = 400;
        return { error: phoneResult.error };
    }
    const hourlyRateResult = normalizeHourlyRate(body.hourly_rate);
    if (hourlyRateResult.error) {
        set.status = 400;
        return { error: hourlyRateResult.error };
    }

    await updateUserById({
        id: existingUser.id,
        full_name: body.full_name.trim(),
        email: professionalEmailResult.email,
        personal_email: personalEmailResult.email,
        phone: phoneResult.phone,
        login_method: loginMethod,
        login_email: loginEmail,
        password_hash: passwordHash,
        hourly_rate: hourlyRateResult.rate,
        update_password: updatePassword,
    });

    if (typeof body.login_active === "boolean" && !!existingUser.login_active !== body.login_active) {
        await updateUserLoginActiveById({
            id: existingUser.id,
            login_active: body.login_active,
        });
        if (!body.login_active) {
            await deactivateUserAuthenticationTokensByUserId({ user_id: existingUser.id });
        }
    }

    const user = sanitizeUser(await getUserById({ id: existingUser.id }));

    set.status = 200;
    return { message: "User updated", user };
}

export async function deleteUser({ params, set }) {
    const existingUser = await getUserById({ id: params.id });
    if (!existingUser) {
        set.status = 404;
        return { error: "User not found" };
    }

    await deleteUserById({ id: existingUser.id });
    set.status = 204;
}

export async function updateUserLoginActive({ params, body, set }) {
    const existingUser = await getUserById({ id: params.id });
    if (!existingUser) {
        set.status = 404;
        return { error: "User not found" };
    }

    await updateUserLoginActiveById({
        id: existingUser.id,
        login_active: body.login_active,
    });

    if (!body.login_active) {
        await deactivateUserAuthenticationTokensByUserId({ user_id: existingUser.id });
    }

    const user = sanitizeUser(await getUserById({ id: existingUser.id }));

    set.status = 200;
    return {
        message: body.login_active ? "User login unblocked" : "User login blocked",
        user,
    };
}

/**
 * Resolve effective hourly rate for an assignee on a task project.
 * Project-specific rate wins when present; otherwise default USERS.hourly_rate.
 */
export async function resolveAssigneeHourlyRate({ userId, projectId = null }) {
    const assigneeId = Number(userId || 0);
    if (!(assigneeId >= 1)) {
        return { rate: 0, source: "default" };
    }

    const project = Number(projectId || 0);
    if (project >= 1) {
        const projectRate = await getUserProjectHourlyRate({
            user_id: assigneeId,
            project_id: project,
        });
        if (projectRate && projectRate.hourly_rate != null) {
            const rate = Number(projectRate.hourly_rate);
            if (Number.isFinite(rate) && rate >= 0) {
                return { rate, source: "project" };
            }
        }
    }

    const user = await getUserById({ id: assigneeId });
    const rate = Number(user?.hourly_rate || 0);
    return {
        rate: Number.isFinite(rate) && rate >= 0 ? rate : 0,
        source: "default",
    };
}

export async function listUserProjectRates({ params, set }) {
    const userId = Number(params.id || 0);
    const existingUser = await getUserById({ id: userId });
    if (!existingUser) {
        set.status = 404;
        return { error: "User not found" };
    }

    const rates = await getUserProjectHourlyRatesByUserId({ user_id: userId });
    set.status = 200;
    return { rates };
}

export async function upsertUserProjectRate({ params, body, set }) {
    const userId = Number(params.id || 0);
    const existingUser = await getUserById({ id: userId });
    if (!existingUser) {
        set.status = 404;
        return { error: "User not found" };
    }

    const projectId = Number(body.project_id || 0);
    if (!(projectId >= 1)) {
        set.status = 400;
        return { error: "Project is required" };
    }

    const project = await getCustomerProjectById({ id: projectId });
    if (!project) {
        set.status = 404;
        return { error: "Project not found" };
    }

    const hourlyRateResult = normalizeHourlyRate(body.hourly_rate);
    if (hourlyRateResult.error) {
        set.status = 400;
        return { error: hourlyRateResult.error };
    }
    if (hourlyRateResult.rate == null) {
        set.status = 400;
        return { error: "Hourly rate is required" };
    }

    await upsertUserProjectHourlyRate({
        user_id: userId,
        project_id: projectId,
        hourly_rate: hourlyRateResult.rate,
    });

    const rates = await getUserProjectHourlyRatesByUserId({ user_id: userId });
    set.status = 200;
    return { message: "Project rate saved", rates };
}

export async function deleteUserProjectRate({ params, set }) {
    const userId = Number(params.id || 0);
    const projectId = Number(params.projectId || 0);
    const existingUser = await getUserById({ id: userId });
    if (!existingUser) {
        set.status = 404;
        return { error: "User not found" };
    }
    if (!(projectId >= 1)) {
        set.status = 400;
        return { error: "Project is required" };
    }

    await deleteUserProjectHourlyRate({ user_id: userId, project_id: projectId });
    const rates = await getUserProjectHourlyRatesByUserId({ user_id: userId });
    set.status = 200;
    return { message: "Project rate removed", rates };
}
