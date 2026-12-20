import {
    createCrmCountry,
    getAllCrmCountries,
    getCrmCountryById,
    getCrmCountryByName,
    updateCrmCountryById,
} from "../db/crm_countries.js";
import {
    createCrmDomain,
    getAllCrmDomains,
    getCrmDomainById,
    getCrmDomainByName,
    updateCrmDomainById,
} from "../db/crm_domains.js";
import {
    createCrmProduct,
    getAllCrmProducts,
    getCrmProductById,
    getCrmProductByName,
    updateCrmProductById,
} from "../db/crm_products.js";
import {
    createCrmState,
    getAllCrmStates,
    getCrmStateByCountryAndName,
    getCrmStateById,
    getCrmStatesByCountryId,
    updateCrmStateById,
} from "../db/crm_states.js";
import { requireCrmUser } from "./crm.js";

function parseName(body) {
    const name = String(body?.name || "").trim();
    if (!name) {
        return { error: "Name is required" };
    }
    if (name.length > 128) {
        return { error: "Name is too long" };
    }
    return { name };
}

function parseOptionalId(value) {
    if (value == null || value === "") {
        return null;
    }
    const id = Number(value);
    if (!Number.isInteger(id) || id < 1) {
        return { error: true };
    }
    return id;
}

export async function getCrmConfigOptions({ cookie, set, query }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const activeOnly = String(query?.active_only || "") === "1";
    const countries = await getAllCrmCountries({ active_only: activeOnly });
    const states = await getAllCrmStates({ active_only: activeOnly });
    const domains = await getAllCrmDomains({ active_only: activeOnly });
    const products = await getAllCrmProducts({ active_only: activeOnly });

    set.status = 200;
    return { countries, states, domains, products };
}

export async function getCrmCountries({ cookie, set, query }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }
    const activeOnly = String(query?.active_only || "") === "1";
    set.status = 200;
    return {
        countries: await getAllCrmCountries({ active_only: activeOnly }),
    };
}

export async function addCrmCountry({ body, cookie, set }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }
    const parsed = parseName(body);
    if (parsed.error) {
        set.status = 400;
        return { error: parsed.error };
    }
    const id = await createCrmCountry({ name: parsed.name });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create country (name may already exist)" };
    }
    set.status = 201;
    return { id, message: "Country created" };
}

export async function updateCrmCountry({ params, body, cookie, set }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }
    const existingCountry = await getCrmCountryById({ id: params.id });
    if (!existingCountry) {
        set.status = 404;
        return { error: "Country not found" };
    }
    const parsed = parseName({ name: body.name ?? existingCountry.name });
    if (parsed.error) {
        set.status = 400;
        return { error: parsed.error };
    }
    await updateCrmCountryById({
        id: params.id,
        name: parsed.name,
        active: body.active == null ? existingCountry.active : !!body.active,
    });
    set.status = 200;
    return { message: "Country updated" };
}

export async function getCrmStates({ cookie, set, query }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }
    const activeOnly = String(query?.active_only || "") === "1";
    const countryId = parseOptionalId(query?.country_id);
    if (countryId && countryId.error) {
        set.status = 400;
        return { error: "Invalid country_id" };
    }
    const states = countryId
        ? await getCrmStatesByCountryId({
              country_id: countryId,
              active_only: activeOnly,
          })
        : await getAllCrmStates({ active_only: activeOnly });
    set.status = 200;
    return { states };
}

export async function addCrmState({ body, cookie, set }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }
    const countryId = parseOptionalId(body.country_id);
    if (!countryId || countryId.error) {
        set.status = 400;
        return { error: "Country is required" };
    }
    const country = await getCrmCountryById({ id: countryId });
    if (!country) {
        set.status = 400;
        return { error: "Country not found" };
    }
    const parsed = parseName(body);
    if (parsed.error) {
        set.status = 400;
        return { error: parsed.error };
    }
    const id = await createCrmState({
        country_id: countryId,
        name: parsed.name,
    });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create state (name may already exist)" };
    }
    set.status = 201;
    return { id, message: "State created" };
}

export async function updateCrmState({ params, body, cookie, set }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }
    const existingState = await getCrmStateById({ id: params.id });
    if (!existingState) {
        set.status = 404;
        return { error: "State not found" };
    }
    const parsed = parseName({ name: body.name ?? existingState.name });
    if (parsed.error) {
        set.status = 400;
        return { error: parsed.error };
    }
    await updateCrmStateById({
        id: params.id,
        name: parsed.name,
        active: body.active == null ? existingState.active : !!body.active,
    });
    set.status = 200;
    return { message: "State updated" };
}

export async function getCrmDomains({ cookie, set, query }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }
    const activeOnly = String(query?.active_only || "") === "1";
    set.status = 200;
    return { domains: await getAllCrmDomains({ active_only: activeOnly }) };
}

export async function addCrmDomain({ body, cookie, set }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }
    const parsed = parseName(body);
    if (parsed.error) {
        set.status = 400;
        return { error: parsed.error };
    }
    const id = await createCrmDomain({ name: parsed.name });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create domain (name may already exist)" };
    }
    set.status = 201;
    return { id, message: "Domain created" };
}

export async function updateCrmDomain({ params, body, cookie, set }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }
    const existingDomain = await getCrmDomainById({ id: params.id });
    if (!existingDomain) {
        set.status = 404;
        return { error: "Domain not found" };
    }
    const parsed = parseName({ name: body.name ?? existingDomain.name });
    if (parsed.error) {
        set.status = 400;
        return { error: parsed.error };
    }
    await updateCrmDomainById({
        id: params.id,
        name: parsed.name,
        active: body.active == null ? existingDomain.active : !!body.active,
    });
    set.status = 200;
    return { message: "Domain updated" };
}

export async function getCrmProducts({ cookie, set, query }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }
    const activeOnly = String(query?.active_only || "") === "1";
    set.status = 200;
    return { products: await getAllCrmProducts({ active_only: activeOnly }) };
}

export async function addCrmProduct({ body, cookie, set }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }
    const parsed = parseName(body);
    if (parsed.error) {
        set.status = 400;
        return { error: parsed.error };
    }
    const id = await createCrmProduct({ name: parsed.name });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create product (name may already exist)" };
    }
    set.status = 201;
    return { id, message: "Product created" };
}

export async function updateCrmProduct({ params, body, cookie, set }) {
    const access = await requireCrmUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }
    const existingProduct = await getCrmProductById({ id: params.id });
    if (!existingProduct) {
        set.status = 404;
        return { error: "Product not found" };
    }
    const parsed = parseName({ name: body.name ?? existingProduct.name });
    if (parsed.error) {
        set.status = 400;
        return { error: parsed.error };
    }
    await updateCrmProductById({
        id: params.id,
        name: parsed.name,
        active: body.active == null ? existingProduct.active : !!body.active,
    });
    set.status = 200;
    return { message: "Product updated" };
}

export async function resolveLeadConfigIds({
    country_id = null,
    state_id = null,
    domain_id = null,
    product_id = null,
    country_name = null,
    state_name = null,
    domain_name = null,
    product_name = null,
}) {
    let resolvedCountryId = parseOptionalId(country_id);
    if (resolvedCountryId?.error) {
        return { error: "Invalid country" };
    }
    if (!resolvedCountryId && country_name) {
        const country = await getCrmCountryByName({ name: country_name });
        if (country && !country.active) {
            return { error: "Country is not available" };
        }
        resolvedCountryId = country?.id || null;
    }
    if (resolvedCountryId) {
        const country = await getCrmCountryById({ id: resolvedCountryId });
        if (!country) {
            return { error: "Country is not available" };
        }
    } else {
        resolvedCountryId = null;
    }

    let resolvedStateId = parseOptionalId(state_id);
    if (resolvedStateId?.error) {
        return { error: "Invalid state" };
    }
    if (!resolvedStateId && state_name && resolvedCountryId) {
        const state = await getCrmStateByCountryAndName({
            country_id: resolvedCountryId,
            name: state_name,
        });
        if (state && !state.active) {
            return { error: "State is not available" };
        }
        resolvedStateId = state?.id || null;
    }
    if (resolvedStateId) {
        const state = await getCrmStateById({ id: resolvedStateId });
        if (!state) {
            return { error: "State is not available" };
        }
        if (resolvedCountryId && Number(state.country_id) !== Number(resolvedCountryId)) {
            return { error: "State does not belong to the selected country" };
        }
        if (!resolvedCountryId) {
            resolvedCountryId = state.country_id;
        }
    } else {
        resolvedStateId = null;
    }

    let resolvedDomainId = parseOptionalId(domain_id);
    if (resolvedDomainId?.error) {
        return { error: "Invalid domain" };
    }
    if (!resolvedDomainId && domain_name) {
        const domain = await getCrmDomainByName({ name: domain_name });
        if (domain && !domain.active) {
            return { error: "Domain is not available" };
        }
        resolvedDomainId = domain?.id || null;
    }
    if (resolvedDomainId) {
        const domain = await getCrmDomainById({ id: resolvedDomainId });
        if (!domain) {
            return { error: "Domain is not available" };
        }
    } else {
        resolvedDomainId = null;
    }

    let resolvedProductId = parseOptionalId(product_id);
    if (resolvedProductId?.error) {
        return { error: "Invalid product" };
    }
    if (!resolvedProductId && product_name) {
        const product = await getCrmProductByName({ name: product_name });
        if (product && !product.active) {
            return { error: "Product is not available" };
        }
        resolvedProductId = product?.id || null;
    }
    if (resolvedProductId) {
        const product = await getCrmProductById({ id: resolvedProductId });
        if (!product) {
            return { error: "Product is not available" };
        }
    } else {
        resolvedProductId = null;
    }

    return {
        country_id: resolvedCountryId,
        state_id: resolvedStateId,
        domain_id: resolvedDomainId,
        product_id: resolvedProductId,
    };
}
