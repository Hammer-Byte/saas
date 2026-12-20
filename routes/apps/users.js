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
