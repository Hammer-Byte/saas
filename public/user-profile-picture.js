(() => {
    const changeButton = document.getElementById("user-profile-picture-change-btn");
    const removeButton = document.getElementById("user-profile-picture-remove-btn");
    const input = document.getElementById("user-profile-picture-input");
    const wrapper = document.getElementById("user-profile-picture");
    const pageAlert = document.getElementById("user-alert");
    if (!changeButton || !input || !wrapper) return;

    const userId = Number(document.getElementById("user-detail-form")?.dataset.userId || 0);
    const MAX_BYTES = 5 * 1024 * 1024;

    function showPicture(mediaId) {
        const current = document.getElementById("user-profile-picture-img");
        const image = document.createElement("img");
        image.id = "user-profile-picture-img";
        image.className = "rounded-circle border object-fit-cover";
        image.width = 80;
        image.height = 80;
        image.alt = "Profile picture";
        image.src = `/api/media/${mediaId}?v=${Date.now()}`;
        current.replaceWith(image);
        removeButton.classList.remove("d-none");
        changeButton.textContent = "Change picture";
    }

    function showInitial() {
        const current = document.getElementById("user-profile-picture-img");
        const initial = document.createElement("div");
        initial.id = "user-profile-picture-img";
        initial.className =
            "rounded-circle bg-body-secondary text-secondary d-flex align-items-center justify-content-center fw-semibold fs-3";
        initial.style.width = "80px";
        initial.style.height = "80px";
        initial.textContent = (document.getElementById("user-full-name")?.value || "?")
            .trim()
            .charAt(0)
            .toUpperCase();
        current.replaceWith(initial);
        removeButton.classList.add("d-none");
        changeButton.textContent = "Upload picture";
    }

    changeButton.addEventListener("click", () => input.click());

    input.addEventListener("change", async () => {
        const file = input.files?.[0];
        input.value = "";
        if (!file) return;
        hideAlert(pageAlert);
        if (!file.type.startsWith("image/")) {
            showAlert(pageAlert, "Please choose an image file.", "danger");
            return;
        }
        if (file.size > MAX_BYTES) {
            showAlert(pageAlert, "Profile picture must be 5 MB or smaller.", "danger");
            return;
        }

        changeButton.disabled = true;
        try {
            const upload = new FormData();
            upload.append("file", file);
            const mediaResponse = await fetch("/api/media", {
                method: "POST",
                credentials: "same-origin",
                body: upload,
            });
            const media = await mediaResponse.json().catch(() => ({}));
            if (!mediaResponse.ok) {
                showAlert(pageAlert, media.error || "Failed to upload picture.", "danger");
                return;
            }
            const response = await fetch(`/api/users/${userId}/profile-picture`, {
                method: "PUT",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ media_id: media.id }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(pageAlert, data.error || "Failed to save picture.", "danger");
                return;
            }
            showPicture(media.id);
            showAlert(pageAlert, "Profile picture updated.", "success");
        } catch (error) {
            console.error(error);
            showAlert(pageAlert, "Failed to upload picture.", "danger");
        } finally {
            changeButton.disabled = false;
        }
    });

    removeButton?.addEventListener("click", async () => {
        hideAlert(pageAlert);
        removeButton.disabled = true;
        try {
            const response = await fetch(`/api/users/${userId}/profile-picture`, {
                method: "DELETE",
                credentials: "same-origin",
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(pageAlert, data.error || "Failed to remove picture.", "danger");
                return;
            }
            showInitial();
            showAlert(pageAlert, "Profile picture removed.", "success");
        } catch (error) {
            console.error(error);
            showAlert(pageAlert, "Failed to remove picture.", "danger");
        } finally {
            removeButton.disabled = false;
        }
    });
})();
