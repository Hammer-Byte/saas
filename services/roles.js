import {
    createRole,
    deleteRoleById,
    getAllRoles,
    getRoleById,
    getRoleByTitle,
    updateRoleById,
} from "../db/roles.js";
import { getRoleAuthoritiesByRoleId } from "../db/role_authorities.js";
import { assignAllRolesToSuperAdmins } from "../db/user_roles.js";

export async function getRoles({ set }) {
    const roles = await getAllRoles();
    set.status = 200;
    return { roles };
}

export async function addRole({ body, set }) {
    const title = body.title.trim().toUpperCase();
    if (!title) {
        set.status = 400;
        return { error: "Role title is required" };
    }

    const existingRole = await getRoleByTitle({ title });
    if (existingRole) {
        set.status = 409;
        return { error: "Role already exists" };
    }

    const id = await createRole({ title, active: body.active !== false });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create role" };
    }

    await assignAllRolesToSuperAdmins();

    const role = await getRoleById({ id });
    set.status = 201;
    return { message: "Role created", role };
}

export async function updateRole({ params, body, set }) {
    const existingRole = await getRoleById({ id: params.id });
    if (!existingRole) {
        set.status = 404;
        return { error: "Role not found" };
    }

    const title = body.title.trim().toUpperCase();
    if (!title) {
        set.status = 400;
        return { error: "Role title is required" };
    }

    const duplicate = await getRoleByTitle({ title });
    if (duplicate && Number(duplicate.id) !== Number(existingRole.id)) {
        set.status = 409;
        return { error: "Role already exists" };
    }

    await updateRoleById({
        id: existingRole.id,
        title,
        active: !!body.active,
    });

    const role = await getRoleById({ id: existingRole.id });
    set.status = 200;
    return { message: "Role updated", role };
}

export async function deleteRole({ params, set }) {
    const existingRole = await getRoleById({ id: params.id });
    if (!existingRole) {
        set.status = 404;
        return { error: "Role not found" };
    }

    await deleteRoleById({ id: existingRole.id });
    set.status = 204;
}

export async function getRoleAuthorities({ params, set }) {
    const existingRole = await getRoleById({ id: params.id });
    if (!existingRole) {
        set.status = 404;
        return { error: "Role not found" };
    }

    const roleAuthorities = await getRoleAuthoritiesByRoleId({ role_id: existingRole.id });
    set.status = 200;
    return { role: existingRole, roleAuthorities };
}
