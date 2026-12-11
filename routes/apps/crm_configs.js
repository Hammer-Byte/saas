import { t } from "elysia";
import {
    addCrmCountry,
    addCrmDomain,
    addCrmProduct,
    addCrmState,
    listCrmConfigOptions,
    listCrmCountries,
    listCrmDomains,
    listCrmProducts,
    listCrmStates,
    updateCrmCountry,
    updateCrmDomain,
    updateCrmProduct,
    updateCrmState,
} from "../../services/crm_configs.js";

const nameBody = t.Object({
    name: t.String({ minLength: 1, maxLength: 128 }),
    active: t.Optional(t.Boolean()),
});

export default function (app) {
    return app
        .get("/options", listCrmConfigOptions, {
            query: t.Object({
                active_only: t.Optional(t.String()),
            }),
            detail: {
                tags: ["CRM Configs"],
                summary: "List countries, states, domains, and products",
            },
        })
        .get("/countries", listCrmCountries, {
            query: t.Object({
                active_only: t.Optional(t.String()),
            }),
            detail: {
                tags: ["CRM Configs"],
                summary: "List countries",
            },
        })
        .post("/countries", addCrmCountry, {
            body: nameBody,
            detail: {
                tags: ["CRM Configs"],
                summary: "Create country",
            },
        })
        .patch("/countries/:id", updateCrmCountry, {
            params: t.Object({ id: t.Numeric() }),
            body: t.Object({
                name: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
                active: t.Optional(t.Boolean()),
            }),
            detail: {
                tags: ["CRM Configs"],
                summary: "Update country",
            },
        })
        .get("/states", listCrmStates, {
            query: t.Object({
                country_id: t.Optional(t.String()),
                active_only: t.Optional(t.String()),
            }),
            detail: {
                tags: ["CRM Configs"],
                summary: "List states",
            },
        })
        .post("/states", addCrmState, {
            body: t.Object({
                country_id: t.Numeric({ minimum: 1 }),
                name: t.String({ minLength: 1, maxLength: 128 }),
            }),
            detail: {
                tags: ["CRM Configs"],
                summary: "Create state",
            },
        })
        .patch("/states/:id", updateCrmState, {
            params: t.Object({ id: t.Numeric() }),
            body: t.Object({
                name: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
                active: t.Optional(t.Boolean()),
            }),
            detail: {
                tags: ["CRM Configs"],
                summary: "Update state",
            },
        })
        .get("/domains", listCrmDomains, {
            query: t.Object({
                active_only: t.Optional(t.String()),
            }),
            detail: {
                tags: ["CRM Configs"],
                summary: "List domains",
            },
        })
        .post("/domains", addCrmDomain, {
            body: nameBody,
            detail: {
                tags: ["CRM Configs"],
                summary: "Create domain",
            },
        })
        .patch("/domains/:id", updateCrmDomain, {
            params: t.Object({ id: t.Numeric() }),
            body: t.Object({
                name: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
                active: t.Optional(t.Boolean()),
            }),
            detail: {
                tags: ["CRM Configs"],
                summary: "Update domain",
            },
        })
        .get("/products", listCrmProducts, {
            query: t.Object({
                active_only: t.Optional(t.String()),
            }),
            detail: {
                tags: ["CRM Configs"],
                summary: "List products",
            },
        })
        .post("/products", addCrmProduct, {
            body: nameBody,
            detail: {
                tags: ["CRM Configs"],
                summary: "Create product",
            },
        })
        .patch("/products/:id", updateCrmProduct, {
            params: t.Object({ id: t.Numeric() }),
            body: t.Object({
                name: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
                active: t.Optional(t.Boolean()),
            }),
            detail: {
                tags: ["CRM Configs"],
                summary: "Update product",
            },
        });
}
