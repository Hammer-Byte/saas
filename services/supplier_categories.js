import {
    countSupplierCategoryLinksByCategoryId,
    createSupplierCategory,
    deleteSupplierCategoryById,
    getAllSupplierCategories,
    getSupplierCategoryById,
    getSupplierCategoryByName,
    updateSupplierCategoryById,
} from "../db/supplier_categories.js";
import {
    countSupplierSubcategoryLinksBySubcategoryId,
    createSupplierSubcategory,
    deleteSupplierSubcategoryById,
    getAllSupplierSubcategories,
    getSupplierSubcategoriesByCategoryId,
    getSupplierSubcategoryByCategoryIdAndName,
    getSupplierSubcategoryById,
    updateSupplierSubcategoryById,
} from "../db/supplier_subcategories.js";
import { requireSuppliersUser } from "./suppliers.js";

function asName(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ");
}

export async function listSupplierCategories({ cookie, set }) {
    const access = await requireSuppliersUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const [categories, subcategories] = await Promise.all([
        getAllSupplierCategories(),
        getAllSupplierSubcategories(),
    ]);

    const subcategoriesByCategory = new Map();
    for (const subcategory of subcategories) {
        const categoryId = Number(subcategory.category_id);
        if (!subcategoriesByCategory.has(categoryId)) {
            subcategoriesByCategory.set(categoryId, []);
        }
        subcategoriesByCategory.get(categoryId).push(subcategory);
    }

    set.status = 200;
    return {
        categories: categories.map((category) => ({
            ...category,
            subcategories: subcategoriesByCategory.get(Number(category.id)) || [],
        })),
        subcategories,
    };
}

export async function addSupplierCategory({ body, cookie, set }) {
    const access = await requireSuppliersUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Category name is required" };
    }

    const existingCategory = await getSupplierCategoryByName({ name });
    if (existingCategory) {
        set.status = 409;
        return { error: "Category already exists" };
    }

    const id = await createSupplierCategory({ name });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create category" };
    }

    set.status = 201;
    return {
        message: "Category created",
        category: await getSupplierCategoryById({ id }),
    };
}

export async function updateSupplierCategory({ params, body, cookie, set }) {
    const access = await requireSuppliersUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const existingCategory = await getSupplierCategoryById({ id: params.id });
    if (!existingCategory) {
        set.status = 404;
        return { error: "Category not found" };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Category name is required" };
    }

    const duplicateCategory = await getSupplierCategoryByName({ name });
    if (
        duplicateCategory &&
        Number(duplicateCategory.id) !== Number(existingCategory.id)
    ) {
        set.status = 409;
        return { error: "Category already exists" };
    }

    await updateSupplierCategoryById({ id: existingCategory.id, name });
    set.status = 200;
    return {
        message: "Category updated",
        category: await getSupplierCategoryById({ id: existingCategory.id }),
    };
}

export async function deleteSupplierCategory({ params, cookie, set }) {
    const access = await requireSuppliersUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const existingCategory = await getSupplierCategoryById({ id: params.id });
    if (!existingCategory) {
        set.status = 404;
        return { error: "Category not found" };
    }

    const linkCount = await countSupplierCategoryLinksByCategoryId({
        category_id: existingCategory.id,
    });
    if (linkCount > 0) {
        set.status = 409;
        return {
            error: "Category is assigned to one or more suppliers and cannot be deleted",
        };
    }

    const childSubcategories = await getSupplierSubcategoriesByCategoryId({
        category_id: existingCategory.id,
    });
    for (const subcategory of childSubcategories) {
        const subcategoryLinkCount = await countSupplierSubcategoryLinksBySubcategoryId({
            subcategory_id: subcategory.id,
        });
        if (subcategoryLinkCount > 0) {
            set.status = 409;
            return {
                error: "A subcategory under this category is assigned to suppliers and cannot be deleted",
            };
        }
    }

    await deleteSupplierCategoryById({ id: existingCategory.id });
    set.status = 204;
}

export async function addSupplierSubcategory({ body, cookie, set }) {
    const access = await requireSuppliersUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const category = await getSupplierCategoryById({ id: body?.category_id });
    if (!category) {
        set.status = 404;
        return { error: "Category not found" };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Subcategory name is required" };
    }

    const existingSubcategory = await getSupplierSubcategoryByCategoryIdAndName({
        category_id: category.id,
        name,
    });
    if (existingSubcategory) {
        set.status = 409;
        return { error: "Subcategory already exists in this category" };
    }

    const id = await createSupplierSubcategory({
        category_id: category.id,
        name,
    });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create subcategory" };
    }

    set.status = 201;
    return {
        message: "Subcategory created",
        subcategory: await getSupplierSubcategoryById({ id }),
    };
}

export async function updateSupplierSubcategory({ params, body, cookie, set }) {
    const access = await requireSuppliersUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const existingSubcategory = await getSupplierSubcategoryById({ id: params.id });
    if (!existingSubcategory) {
        set.status = 404;
        return { error: "Subcategory not found" };
    }

    const category = await getSupplierCategoryById({ id: body?.category_id });
    if (!category) {
        set.status = 404;
        return { error: "Category not found" };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Subcategory name is required" };
    }

    const duplicateSubcategory = await getSupplierSubcategoryByCategoryIdAndName({
        category_id: category.id,
        name,
    });
    if (
        duplicateSubcategory &&
        Number(duplicateSubcategory.id) !== Number(existingSubcategory.id)
    ) {
        set.status = 409;
        return { error: "Subcategory already exists in this category" };
    }

    await updateSupplierSubcategoryById({
        id: existingSubcategory.id,
        category_id: category.id,
        name,
    });

    set.status = 200;
    return {
        message: "Subcategory updated",
        subcategory: await getSupplierSubcategoryById({ id: existingSubcategory.id }),
    };
}

export async function deleteSupplierSubcategory({ params, cookie, set }) {
    const access = await requireSuppliersUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const existingSubcategory = await getSupplierSubcategoryById({ id: params.id });
    if (!existingSubcategory) {
        set.status = 404;
        return { error: "Subcategory not found" };
    }

    const linkCount = await countSupplierSubcategoryLinksBySubcategoryId({
        subcategory_id: existingSubcategory.id,
    });
    if (linkCount > 0) {
        set.status = 409;
        return {
            error: "Subcategory is assigned to one or more suppliers and cannot be deleted",
        };
    }

    await deleteSupplierSubcategoryById({ id: existingSubcategory.id });
    set.status = 204;
}
