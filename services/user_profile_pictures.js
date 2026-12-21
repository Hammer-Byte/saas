import { filer } from "@hammerbyte/utils";
import { getMediaById } from "../db/media.js";
import { getUserById } from "../db/users.js";
import {
    deleteUserProfilePictureByUserId,
    getUserProfilePictureByUserId,
    upsertUserProfilePicture,
} from "../db/user_profile_pictures.js";
import { getCurrentUser } from "./authentication.js";

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

async function authorizeUserPictureAccess({ params, cookie, set }) {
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
        return { error: "You can only change your own profile picture" };
    }
    return { user };
}

export async function updateUserProfilePicture({ params, body, cookie, set }) {
    const access = await authorizeUserPictureAccess({ params, cookie, set });
    if (access.error) return access;

    const media = await getMediaById({ id: body.media_id });
    const extension = media ? filer.getExtensionByFileName(media.file)?.toLowerCase() : null;
    if (!media || !IMAGE_EXTENSIONS.has(extension)) {
        set.status = 400;
        return { error: "Profile picture must be a JPG, PNG, WEBP or GIF image" };
    }

    await upsertUserProfilePicture({ user_id: access.user.id, media_id: media.id });

    set.status = 200;
    return { message: "Profile picture updated", media_id: media.id };
}

export async function deleteUserProfilePicture({ params, cookie, set }) {
    const access = await authorizeUserPictureAccess({ params, cookie, set });
    if (access.error) return access;

    const existingPicture = await getUserProfilePictureByUserId({ user_id: access.user.id });
    if (existingPicture) {
        await deleteUserProfilePictureByUserId({ user_id: access.user.id });
    }

    set.status = 200;
    return { message: "Profile picture removed" };
}
