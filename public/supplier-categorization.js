document.addEventListener("DOMContentLoaded", () => {
    const pageAlert = document.getElementById("categorization-alert");
    const categoryModalElement = document.getElementById("category-modal");
    const subcategoryModalElement = document.getElementById("subcategory-modal");
    const categoryForm = document.getElementById("category-form");
    const subcategoryForm = document.getElementById("subcategory-form");
    const categoryFormAlert = document.getElementById("category-form-alert");
    const subcategoryFormAlert = document.getElementById("subcategory-form-alert");
    const categoryIdInput = document.getElementById("category-id");
    const categoryNameInput = document.getElementById("category-name");
    const categoryModalLabel = document.getElementById("category-modal-label");
    const subcategoryIdInput = document.getElementById("subcategory-id");
    const subcategoryNameInput = document.getElementById("subcategory-name");
    const subcategoryCategoryIdInput = document.getElementById("subcategory-category-id");
    const subcategoryModalLabel = document.getElementById("subcategory-modal-label");
    const categoryModal = categoryModalElement
        ? bootstrap.Modal.getOrCreateInstance(categoryModalElement)
        : null;
    const subcategoryModal = subcategoryModalElement
        ? bootstrap.Modal.getOrCreateInstance(subcategoryModalElement)
        : null;

    function resetCategoryForm() {
        window.hideAlert?.(categoryFormAlert);
        categoryIdInput.value = "";
        categoryNameInput.value = "";
        categoryModalLabel.textContent = "Add category";
    }

    function resetSubcategoryForm({ categoryId = "" } = {}) {
        window.hideAlert?.(subcategoryFormAlert);
        subcategoryIdInput.value = "";
        subcategoryNameInput.value = "";
        if (categoryId) {
            subcategoryCategoryIdInput.value = categoryId;
        }
        subcategoryModalLabel.textContent = "Add subcategory";
    }

    document.getElementById("open-add-category-btn")?.addEventListener("click", () => {
        resetCategoryForm();
    });

    document.querySelectorAll(".category-edit-btn").forEach((button) => {
        button.addEventListener("click", () => {
            const card = button.closest(".category-card");
            if (!card) {
                return;
            }
            resetCategoryForm();
            categoryIdInput.value = card.dataset.id || "";
            categoryNameInput.value = card.dataset.name || "";
            categoryModalLabel.textContent = "Edit category";
            categoryModal?.show();
        });
    });

    document.querySelectorAll(".add-subcategory-btn").forEach((button) => {
        button.addEventListener("click", () => {
            resetSubcategoryForm({ categoryId: button.dataset.categoryId || "" });
            subcategoryModal?.show();
        });
    });

    document.querySelectorAll(".subcategory-edit-btn").forEach((button) => {
        button.addEventListener("click", () => {
            const row = button.closest("tr");
            if (!row) {
                return;
            }
            resetSubcategoryForm();
            subcategoryIdInput.value = row.dataset.id || "";
            subcategoryNameInput.value = row.dataset.name || "";
            subcategoryCategoryIdInput.value = row.dataset.categoryId || "";
            subcategoryModalLabel.textContent = "Edit subcategory";
            subcategoryModal?.show();
        });
    });

    document.querySelectorAll(".category-delete-btn").forEach((button) => {
        button.addEventListener("click", async () => {
            const card = button.closest(".category-card");
            if (!card) {
                return;
            }
            const confirmed = await window.showConfirm?.({
                title: "Delete category",
                description: `Delete “${card.dataset.name}”? Subcategories under it will also be removed if unused.`,
                choices: [
                    { label: "Cancel", value: false },
                    { label: "Delete", value: true, variant: "danger" },
                ],
            });
            if (!confirmed) {
                return;
            }
            try {
                const response = await fetch(`/api/supplier-categories/${card.dataset.id}`, {
                    method: "DELETE",
                    credentials: "same-origin",
                });
                if (response.status === 204) {
                    window.location.reload();
                    return;
                }
                const data = await response.json().catch(() => ({}));
                window.showAlert?.(
                    pageAlert,
                    data.error || "Could not delete category",
                    "danger",
                );
            } catch {
                window.showAlert?.(pageAlert, "Could not delete category", "danger");
            }
        });
    });

    document.querySelectorAll(".subcategory-delete-btn").forEach((button) => {
        button.addEventListener("click", async () => {
            const row = button.closest("tr");
            if (!row) {
                return;
            }
            const confirmed = await window.showConfirm?.({
                title: "Delete subcategory",
                description: `Delete “${row.dataset.name}”?`,
                choices: [
                    { label: "Cancel", value: false },
                    { label: "Delete", value: true, variant: "danger" },
                ],
            });
            if (!confirmed) {
                return;
            }
            try {
                const response = await fetch(`/api/supplier-subcategories/${row.dataset.id}`, {
                    method: "DELETE",
                    credentials: "same-origin",
                });
                if (response.status === 204) {
                    window.location.reload();
                    return;
                }
                const data = await response.json().catch(() => ({}));
                window.showAlert?.(
                    pageAlert,
                    data.error || "Could not delete subcategory",
                    "danger",
                );
            } catch {
                window.showAlert?.(pageAlert, "Could not delete subcategory", "danger");
            }
        });
    });

    categoryForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        window.hideAlert?.(categoryFormAlert);
        const id = categoryIdInput.value.trim();
        const payload = { name: categoryNameInput.value.trim() };
        if (!payload.name) {
            window.showAlert?.(categoryFormAlert, "Category name is required", "danger");
            return;
        }

        const submitButton = document.getElementById("category-form-submit");
        if (submitButton) {
            submitButton.disabled = true;
        }
        try {
            const response = await fetch(
                id ? `/api/supplier-categories/${id}` : "/api/supplier-categories",
                {
                    method: id ? "PATCH" : "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify(payload),
                },
            );
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                window.showAlert?.(
                    categoryFormAlert,
                    data.error || "Could not save category",
                    "danger",
                );
                return;
            }
            categoryModal?.hide();
            window.location.reload();
        } catch {
            window.showAlert?.(categoryFormAlert, "Could not save category", "danger");
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
            }
        }
    });

    subcategoryForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        window.hideAlert?.(subcategoryFormAlert);
        const id = subcategoryIdInput.value.trim();
        const payload = {
            category_id: Number(subcategoryCategoryIdInput.value),
            name: subcategoryNameInput.value.trim(),
        };
        if (!payload.name) {
            window.showAlert?.(subcategoryFormAlert, "Subcategory name is required", "danger");
            return;
        }

        const submitButton = document.getElementById("subcategory-form-submit");
        if (submitButton) {
            submitButton.disabled = true;
        }
        try {
            const response = await fetch(
                id ? `/api/supplier-subcategories/${id}` : "/api/supplier-subcategories",
                {
                    method: id ? "PATCH" : "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify(payload),
                },
            );
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                window.showAlert?.(
                    subcategoryFormAlert,
                    data.error || "Could not save subcategory",
                    "danger",
                );
                return;
            }
            subcategoryModal?.hide();
            window.location.reload();
        } catch {
            window.showAlert?.(subcategoryFormAlert, "Could not save subcategory", "danger");
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
            }
        }
    });
});
