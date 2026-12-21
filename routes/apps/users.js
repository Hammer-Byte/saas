import { t } from "elysia";
import {
    USER_LOGIN_EMAILS,
    USER_LOGIN_METHODS,
    USER_PHONE_PATTERN,
    USER_PROFESSIONAL_EMAIL_PATTERN,
} from "../../constants.js";
import {
    addUser,
    deleteUser,
    deleteUserProjectRate,
    getUserProjectRates,
    updateUser,
    updateUserLoginActive,
    upsertUserProjectRate,
} from "../../services/users.js";
import { getUserRoles } from "../../services/user_roles.js";
import {
    addUserSmtpAccount,
    deleteUserSmtpAccount,
    getUserSmtpAccounts,
    testUserSmtpAccount,
    updateUserSmtpAccount,
    updateUserSmtpAccountDefault,
} from "../../services/user_smtp_accounts.js";
import {
    deleteUserProfilePicture,
    updateUserProfilePicture,
} from "../../services/user_profile_pictures.js";
import {
    getUserNotificationPreferences,
    updateUserNotificationPreferences,
} from "../../services/user_notification_preferences.js";



export default function (app) {
    return app
        .post("/", addUser, {
            body: t.Object({
                full_name: t.String({
                    minLength: 1,
                    maxLength: 128,
                    error: "Full name is required",
                }),
                email: t.String({
                    minLength: 18,
                    maxLength: 48,
                    pattern: USER_PROFESSIONAL_EMAIL_PATTERN,
                    error: "Professional email must be @hammerbyte.co.in",
                }),
                personal_email: t.String({
                    minLength: 3,
                    maxLength: 128,
                    format: "email",
                    error: "Personal email is required",
                }),
                phone: t.String({
                    pattern: USER_PHONE_PATTERN,
                    error: "Valid phone is required",
                }),
                login_method: t.Union([
                    t.Literal(USER_LOGIN_METHODS.OTP),
                    t.Literal(USER_LOGIN_METHODS.PASSWORD),
                    t.Literal(USER_LOGIN_METHODS.BOTH),
                ]),
                login_email: t.Union([
                    t.Literal(USER_LOGIN_EMAILS.PROFESSIONAL),
                    t.Literal(USER_LOGIN_EMAILS.PERSONAL),
                ]),
                password: t.Optional(t.String({ maxLength: 128 })),
                hourly_rate: t.Optional(t.Union([t.Numeric({ minimum: 0 }), t.Null()])),
            }),
            detail: {
                tags: ["Users"],
                summary: "Create user",
            },
        })
        .patch("/", updateUser, {
            body: t.Object({
                id: t.Numeric({ minimum: 1 }),
                full_name: t.String({
                    minLength: 1,
                    maxLength: 128,
                    error: "Full name is required",
                }),
                email: t.String({
                    minLength: 18,
                    maxLength: 48,
                    pattern: USER_PROFESSIONAL_EMAIL_PATTERN,
                    error: "Professional email must be @hammerbyte.co.in",
                }),
                personal_email: t.String({
                    minLength: 3,
                    maxLength: 128,
                    format: "email",
                    error: "Personal email is required",
                }),
                phone: t.String({
                    pattern: USER_PHONE_PATTERN,
                    error: "Valid phone is required",
                }),
                login_method: t.Union([
                    t.Literal(USER_LOGIN_METHODS.OTP),
                    t.Literal(USER_LOGIN_METHODS.PASSWORD),
                    t.Literal(USER_LOGIN_METHODS.BOTH),
                ]),
                login_email: t.Union([
                    t.Literal(USER_LOGIN_EMAILS.PROFESSIONAL),
                    t.Literal(USER_LOGIN_EMAILS.PERSONAL),
                ]),
                password: t.Optional(t.String({ maxLength: 128 })),
                hourly_rate: t.Optional(t.Union([t.Numeric({ minimum: 0 }), t.Null()])),
                login_active: t.Optional(t.Boolean()),
            }),
            detail: {
                tags: ["Users"],
                summary: "Update user",
            },
        })
        .put("/:id/profile-picture", updateUserProfilePicture, {
            params: t.Object({
                id: t.Numeric(),
            }),
            body: t.Object({
                media_id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["Users"],
                summary: "Set a user's profile picture from an uploaded media id",
            },
        })
        .delete("/:id/profile-picture", deleteUserProfilePicture, {
            params: t.Object({
                id: t.Numeric(),
            }),
            detail: {
                tags: ["Users"],
                summary: "Remove a user's profile picture",
            },
        })
        .get("/:id/smtp-accounts", getUserSmtpAccounts, {
            params: t.Object({
                id: t.Numeric(),
            }),
            detail: {
                tags: ["Users"],
                summary: "List SMTP accounts for a user (passwords never returned)",
            },
        })
        .post("/:id/smtp-accounts", addUserSmtpAccount, {
            params: t.Object({
                id: t.Numeric(),
            }),
            body: t.Object({
                label: t.String({ minLength: 1, maxLength: 64, error: "Label is required" }),
                host: t.String({ minLength: 1, maxLength: 255, error: "Host is required" }),
                port: t.Numeric({ minimum: 1, maximum: 65535, error: "Valid port is required" }),
                secure: t.Boolean(),
                username: t.String({ minLength: 1, maxLength: 255, error: "Username is required" }),
                password: t.String({ minLength: 1, maxLength: 512, error: "Password is required" }),
                from_name: t.Optional(t.String({ maxLength: 128 })),
                from_email: t.String({ minLength: 3, maxLength: 255, format: "email", error: "Valid from email is required" }),
            }),
            detail: {
                tags: ["Users"],
                summary: "Add an SMTP account for a user",
            },
        })
        .post("/:id/smtp-accounts/test", testUserSmtpAccount, {
            params: t.Object({
                id: t.Numeric(),
            }),
            body: t.Object({
                account_id: t.Optional(t.Numeric({ minimum: 1 })),
                host: t.Optional(t.String({ maxLength: 255 })),
                port: t.Optional(t.Numeric({ minimum: 1, maximum: 65535 })),
                secure: t.Optional(t.Boolean()),
                username: t.Optional(t.String({ maxLength: 255 })),
                password: t.Optional(t.String({ maxLength: 512 })),
                from_name: t.Optional(t.String({ maxLength: 128 })),
                from_email: t.Optional(t.String({ maxLength: 255 })),
                to: t.Optional(t.String({ maxLength: 255, format: "email", error: "Valid recipient email is required" })),
            }),
            detail: {
                tags: ["Users"],
                summary: "Test an SMTP connection (saved account or unsaved form values), optionally sending a test email",
            },
        })
        .patch("/:id/smtp-accounts/:accountId", updateUserSmtpAccount, {
            params: t.Object({
                id: t.Numeric(),
                accountId: t.Numeric(),
            }),
            body: t.Object({
                label: t.String({ minLength: 1, maxLength: 64, error: "Label is required" }),
                host: t.String({ minLength: 1, maxLength: 255, error: "Host is required" }),
                port: t.Numeric({ minimum: 1, maximum: 65535, error: "Valid port is required" }),
                secure: t.Boolean(),
                username: t.String({ minLength: 1, maxLength: 255, error: "Username is required" }),
                password: t.Optional(t.String({ maxLength: 512 })),
                from_name: t.Optional(t.String({ maxLength: 128 })),
                from_email: t.String({ minLength: 3, maxLength: 255, format: "email", error: "Valid from email is required" }),
            }),
            detail: {
                tags: ["Users"],
                summary: "Update an SMTP account (blank password keeps the current one)",
            },
        })
        .patch("/:id/smtp-accounts/:accountId/default", updateUserSmtpAccountDefault, {
            params: t.Object({
                id: t.Numeric(),
                accountId: t.Numeric(),
            }),
            detail: {
                tags: ["Users"],
                summary: "Make an SMTP account the user's default",
            },
        })
        .delete("/:id/smtp-accounts/:accountId", deleteUserSmtpAccount, {
            params: t.Object({
                id: t.Numeric(),
                accountId: t.Numeric(),
            }),
            detail: {
                tags: ["Users"],
                summary: "Delete an SMTP account",
            },
        })
        .get("/:id/roles", getUserRoles, {
            params: t.Object({
                id: t.Numeric(),
            }),
            detail: {
                tags: ["Users"],
                summary: "List roles for a user",
            },
        })
        .get("/:id/notification-preferences", getUserNotificationPreferences, {
            params: t.Object({
                id: t.Numeric(),
            }),
            detail: {
                tags: ["Users"],
                summary: "Get notification preferences for a user",
            },
        })
        .put("/:id/notification-preferences", updateUserNotificationPreferences, {
            params: t.Object({
                id: t.Numeric(),
            }),
            body: t.Object({
                preferences: t.Array(
                    t.Object({
                        event_key: t.String({ minLength: 1, maxLength: 64 }),
                        enabled: t.Boolean(),
                        use_professional: t.Boolean(),
                        use_personal: t.Boolean(),
                    }),
                ),
            }),
            detail: {
                tags: ["Users"],
                summary: "Save notification preferences for a user",
            },
        })
        .get("/:id/project-rates", getUserProjectRates, {
            params: t.Object({
                id: t.Numeric(),
            }),
            detail: {
                tags: ["Users"],
                summary: "List project-specific hourly rates for a user",
            },
        })
        .put("/:id/project-rates", upsertUserProjectRate, {
            params: t.Object({
                id: t.Numeric(),
            }),
            body: t.Object({
                project_id: t.Numeric({ minimum: 1 }),
                hourly_rate: t.Numeric({ minimum: 0 }),
            }),
            detail: {
                tags: ["Users"],
                summary: "Upsert a project-specific hourly rate for a user",
            },
        })
        .delete("/:id/project-rates/:projectId", deleteUserProjectRate, {
            params: t.Object({
                id: t.Numeric(),
                projectId: t.Numeric(),
            }),
            detail: {
                tags: ["Users"],
                summary: "Delete a project-specific hourly rate for a user",
            },
        })
        .patch("/:id/login-active", updateUserLoginActive, {
            params: t.Object({
                id: t.Numeric(),
            }),
            body: t.Object({
                login_active: t.Boolean(),
            }),
            detail: {
                tags: ["Users"],
                summary: "Block or unblock user login",
            },
        })
        .delete("/:id", deleteUser, {
            params: t.Object({
                id: t.Numeric(),
            }),
            detail: {
                tags: ["Users"],
                summary: "Delete user",
            },
        });
}
