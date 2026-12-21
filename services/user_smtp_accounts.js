import { getUserById } from "../db/users.js";
import {
    createUserSmtpAccount,
    deleteUserSmtpAccountById,
    getAllUserSmtpAccountsByUserId,
    getUserSmtpAccountById,
    getUserSmtpAccountByUserIdAndLabel,
    updateUserSmtpAccountById,
    updateUserSmtpAccountDefaultByUserIdAndId,
    updateUserSmtpAccountTestResultById,
} from "../db/user_smtp_accounts.js";
import {
    decryptSmtpPassword,
    describeSmtpError,
    encryptSmtpPassword,
    sendSmtpTestEmail,
    verifySmtpConnection,
} from "../libs/smtp.js";
import { getCurrentUser } from "./authentication.js";

// A user manages their own SMTP accounts; super admins can manage anyone's.
async function authorizeUserSmtpAccess({ params, cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized" };
    }
    const user = await getUserById({ id: params.id });
    if (!user) {
        set.status = 404;
        return { error: "User not found" };
    }
    if (currentUser.id !== user.id && !currentUser.super_admin) {
        set.status = 403;
        return { error: "You can only manage your own SMTP accounts" };
    }
    return { user, currentUser };
}

async function findOwnedAccount({ params, set, user }) {
    const existingAccount = await getUserSmtpAccountById({ id: params.accountId });
    if (!existingAccount || existingAccount.user_id !== user.id) {
        set.status = 404;
        return { error: "SMTP account not found" };
    }
    return { existingAccount };
}

export async function getUserSmtpAccounts({ params, cookie, set }) {
    const access = await authorizeUserSmtpAccess({ params, cookie, set });
    if (access.error) return access;

    set.status = 200;
    return { accounts: await getAllUserSmtpAccountsByUserId({ user_id: access.user.id }) };
}

export async function addUserSmtpAccount({ params, body, cookie, set }) {
    const access = await authorizeUserSmtpAccess({ params, cookie, set });
    if (access.error) return access;

    const label = body.label.trim();
    if (await getUserSmtpAccountByUserIdAndLabel({ user_id: access.user.id, label })) {
        set.status = 409;
        return { error: "You already have an SMTP account with this label" };
    }

    const existingAccounts = await getAllUserSmtpAccountsByUserId({ user_id: access.user.id });
    const id = await createUserSmtpAccount({
        user_id: access.user.id,
        label,
        host: body.host.trim(),
        port: body.port,
        secure: body.secure,
        username: body.username.trim(),
        password_encrypted: await encryptSmtpPassword(body.password),
        from_name: body.from_name?.trim() || null,
        from_email: body.from_email.trim(),
        is_default: existingAccounts.length === 0,
    });
    if (!id) {
        set.status = 400;
        return { error: "Failed to add SMTP account" };
    }

    set.status = 201;
    return {
        message: "SMTP account added",
        accounts: await getAllUserSmtpAccountsByUserId({ user_id: access.user.id }),
    };
}

export async function updateUserSmtpAccount({ params, body, cookie, set }) {
    const access = await authorizeUserSmtpAccess({ params, cookie, set });
    if (access.error) return access;
    const owned = await findOwnedAccount({ params, set, user: access.user });
    if (owned.error) return owned;

    const label = body.label.trim();
    const sameLabelAccount = await getUserSmtpAccountByUserIdAndLabel({
        user_id: access.user.id,
        label,
    });
    if (sameLabelAccount && sameLabelAccount.id !== owned.existingAccount.id) {
        set.status = 409;
        return { error: "You already have an SMTP account with this label" };
    }

    await updateUserSmtpAccountById({
        id: owned.existingAccount.id,
        label,
        host: body.host.trim(),
        port: body.port,
        secure: body.secure,
        username: body.username.trim(),
        password_encrypted: body.password ? await encryptSmtpPassword(body.password) : null,
        from_name: body.from_name?.trim() || null,
        from_email: body.from_email.trim(),
    });

    set.status = 200;
    return {
        message: "SMTP account updated",
        accounts: await getAllUserSmtpAccountsByUserId({ user_id: access.user.id }),
    };
}

export async function updateUserSmtpAccountDefault({ params, cookie, set }) {
    const access = await authorizeUserSmtpAccess({ params, cookie, set });
    if (access.error) return access;
    const owned = await findOwnedAccount({ params, set, user: access.user });
    if (owned.error) return owned;

    await updateUserSmtpAccountDefaultByUserIdAndId({
        user_id: access.user.id,
        id: owned.existingAccount.id,
    });

    set.status = 200;
    return {
        message: "Default SMTP account updated",
        accounts: await getAllUserSmtpAccountsByUserId({ user_id: access.user.id }),
    };
}

export async function deleteUserSmtpAccount({ params, cookie, set }) {
    const access = await authorizeUserSmtpAccess({ params, cookie, set });
    if (access.error) return access;
    const owned = await findOwnedAccount({ params, set, user: access.user });
    if (owned.error) return owned;

    await deleteUserSmtpAccountById({ id: owned.existingAccount.id });

    const remainingAccounts = await getAllUserSmtpAccountsByUserId({ user_id: access.user.id });
    if (owned.existingAccount.is_default && remainingAccounts.length) {
        await updateUserSmtpAccountDefaultByUserIdAndId({
            user_id: access.user.id,
            id: remainingAccounts[0].id,
        });
    }

    set.status = 200;
    return {
        message: "SMTP account deleted",
        accounts: await getAllUserSmtpAccountsByUserId({ user_id: access.user.id }),
    };
}

// Tests either unsaved form values or a saved account (account_id). Blank fields
// fall back to the saved account, so a saved password never needs to leave the server.
export async function testUserSmtpAccount({ params, body, cookie, set }) {
    const access = await authorizeUserSmtpAccess({ params, cookie, set });
    if (access.error) return access;

    let existingAccount = null;
    if (body.account_id) {
        const owned = await findOwnedAccount({
            params: { accountId: body.account_id },
            set,
            user: access.user,
        });
        if (owned.error) return owned;
        existingAccount = owned.existingAccount;
    }

    const host = body.host?.trim() || existingAccount?.host;
    const username = body.username?.trim() || existingAccount?.username;
    const fromEmail = body.from_email?.trim() || existingAccount?.from_email;
    const port = body.port ?? existingAccount?.port;
    if (!host || !username || !port || !fromEmail) {
        set.status = 400;
        return { error: "Host, port, username and from email are required to test" };
    }

    let password = body.password;
    if (!password && existingAccount) {
        try {
            password = await decryptSmtpPassword(existingAccount.password_encrypted);
        } catch {
            set.status = 400;
            return { error: "Stored password cannot be read. Re-enter the password." };
        }
    }
    if (!password) {
        set.status = 400;
        return { error: "Password is required to test" };
    }

    const account = {
        host,
        port,
        secure: body.secure ?? (existingAccount ? !!existingAccount.secure : false),
        username,
        password,
        from_name: body.from_name?.trim() || existingAccount?.from_name || null,
        from_email: fromEmail,
    };

    let result;
    try {
        await verifySmtpConnection(account);
        if (body.to) {
            await sendSmtpTestEmail(account, { to: body.to.trim() });
        }
        result = { ok: true };
    } catch (error) {
        result = { ok: false, error: describeSmtpError(error, account) };
    }

    if (existingAccount) {
        await updateUserSmtpAccountTestResultById({
            id: existingAccount.id,
            last_test_ok: result.ok,
        });
    }

    set.status = result.ok ? 200 : 400;
    return result.ok
        ? {
              message: body.to
                  ? `Connection OK. Test email sent to ${body.to.trim()}.`
                  : "Connection OK. Login accepted by the SMTP server.",
              accounts: await getAllUserSmtpAccountsByUserId({ user_id: access.user.id }),
          }
        : { error: `SMTP test failed: ${result.error}` };
}
