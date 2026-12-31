import { join } from "node:path";
import { resolveProps } from "../libs/resolve_props.js";
import { Elysia } from "elysia";
import { CONSTANTS } from "@hammerbyte/utils";
import requireSession from "../middlewares/require_session.js";
import { getCurrentUser } from "../services/authentication.js";
import { appPage } from "../libs/app_page.js";
import { isInvoiceOpenForTaskAdd } from "../libs/invoice_open.js";
import { getAllRoles, getRoleById } from "../db/roles.js";
import { getRoleAuthoritiesByRoleId } from "../db/role_authorities.js";
import { getAllAuthorities } from "../db/authorities.js";
import {
    getAllProjectApplications,
    getProjectApplicationById,
    getProjectApplicationsByProjectId,
} from "../db/project_applications.js";
import { getAllServices, getServiceById } from "../db/services.js";
import { getAllApplicationServicesByApplicationId, getApplicationServiceById } from "../db/application_services.js";
import { getAllInquiries, getInquiryById } from "../db/inquiries.js";
import { getAllInquiryActivitiesByInquiryId } from "../db/inquiry_activities.js";
import { getAllInquiryFollowupsByInquiryId } from "../db/inquiry_followups.js";
import { getAllInquiryNotesByInquiryId } from "../db/inquiry_notes.js";
import { buildInquiryReport } from "../services/inquiry_report.js";
import { getMailsByApplicationServiceId } from "../db/mails.js";
import { getAllCustomers, getCustomerById } from "../db/customers.js";
import { getCustomerEmailsByCustomerId } from "../db/customer_emails.js";
import { getCustomerPhonesByCustomerId } from "../db/customer_phones.js";
import {
    getAllCustomerProjects,
    getCustomerProjectById,
    getCustomerProjectsByCustomerId,
} from "../db/customer_projects.js";
import { getProjectDocumentsByProjectId } from "../db/project_documents.js";
import { getAllInternalDocuments } from "../db/internal_documents.js";
import { getAllGemDocuments } from "../db/gem_documents.js";
import { getServerById } from "../db/servers.js";
import { buildServerPageData } from "../libs/server_pages.js";
import {
    getExpenseById,
    getExpensesByCreatedOnRange,
    getExpensesByDateRange,
    getExpensesByProjectId,
} from "../db/expenses.js";
import {
    getAllCustomerInvoices,
    getCustomerInvoiceById,
    getCustomerInvoicesByProjectId,
} from "../db/customer_invoices.js";
import {
    buildCustomerInvoiceReminderEmail,
    canManageInvoices,
    canUseInvoices,
    getServiceUsagesForProject,
} from "../services/customer_invoices.js";
import { getInvoiceItemsByCustomerInvoiceId } from "../db/invoice_items.js";
import {
    getInvoicePaymentsByCreatedOnRange,
    getInvoicePaymentsByCustomerInvoiceId,
} from "../db/invoice_payments.js";
import {
    getAllUsers,
    getLoginActiveUsers,
    getUserByEmail,
    getUserById,
} from "../db/users.js";
import { getUserProfilePictureByUserId } from "../db/user_profile_pictures.js";
import { getAllUserSmtpAccountsByUserId } from "../db/user_smtp_accounts.js";
import { getUserRolesByUserId } from "../db/user_roles.js";
import { getUserProjectHourlyRatesByUserId } from "../db/user_project_hourly_rates.js";
import {
    getAllContracts,
    getContractById,
    getContractBySigningCode,
    getContractsByEmails,
} from "../db/contracts.js";
import { getContractClausesByContractId } from "../db/contract_clauses.js";
import { getClauseSubclausesByContractId } from "../db/clause_subclauses.js";
import { getAllContractAttachments } from "../db/contract_attachments.js";
import { getContractRequiredAttachmentsByContractId } from "../db/contract_required_attachments.js";
import { getAllGemTenderScanFindsByTenderId } from "../db/gem_tender_scan_finds.js";
import { getAllGemTenderCategorySearchKeywordsByCategoryId } from "../db/gem_tender_category_search_keywords.js";
import {
    getAllGemTenderCategories,
    getGemTenderCategoryById,
} from "../db/gem_tender_categories.js";
import { canUseGemCategories } from "../services/gem_categories.js";
import {
    GEM_SCANNER_FEATURES,
    gemScannerPageAccess,
    hasGemScannerAccess,
} from "../services/gem_scanner_access.js";
import { getAllGemTenderScanRuns } from "../db/gem_tender_scan_runs.js";
import { resolveGemScanHistoryRange } from "../services/gem_tender_scan_runs.js";
import {
    GEM_TENDER_SCAN_ITEM_OUTCOME_LABELS,
    GEM_TENDER_SCAN_ITEM_TYPE_LABELS,
    GEM_TENDER_SCAN_STATUS_LABELS,
    GEM_TENDER_SCAN_TYPE_LABELS,
} from "../constants.js";
import {
    getAllGemTenders,
    getGemTenderById,
} from "../db/gem_tenders.js";
import { getAllGemTenderActivitiesByTenderId } from "../db/gem_tender_activities.js";
import { getAllGemTenderCommentsByTenderId } from "../db/gem_tender_comments.js";
import { getAllGemTenderDocumentsByTenderId } from "../db/gem_tender_documents.js";
import { buildGemTenderReport } from "../services/gem_tender_report.js";
import { loadGemTenderContacts } from "../services/gem_tender_contacts.js";
import { canManageTenderDocuments } from "../services/gem_tender_documents.js";
import { canUseGemTenders, relockStateOf } from "../services/gem_tenders.js";
import { canManageInternalDocuments } from "../services/internal_documents.js";
import {
    canManageGemDocuments,
    canUseGemSection,
} from "../services/gem_documents.js";
import { canAssignGemTenderVendors } from "../services/gem_vendors.js";
import {
    attachVendorsToCategories,
    attachCategoriesToVendors,
    getAllGemVendors,
    getGemVendorById,
    getGemVendorsByTenderCategoryIds,
    getGemTenderVendorsByTenderId,
    getGemTenderVendorsByTenderIds,
} from "../db/gem_vendors.js";
import {
    countGemVendorDocumentsByVendorIds,
    getGemVendorDocumentsByVendorId,
} from "../db/gem_vendor_documents.js";
import { getProductPhrasesForVendor } from "../db/gem_vendor_product_phrases.js";
import { canManageGemVendorDocuments } from "../services/gem_vendor_documents.js";
import { getAllAiRuleTabs } from "../db/ai_rule_tabs.js";
import { getAiRulesByTabId } from "../db/ai_rules.js";
import {
    canUseAiRuleEngine,
    ensureGemAiRuleTab,
} from "../services/ai_rule_engine.js";
import { getAllAiPlatforms } from "../db/ai_platforms.js";
import {
    canUseAiPlatforms,
    loadAiPlatformOptions,
    toPublicAiPlatform,
} from "../services/ai_platforms.js";
import { AI_MODULES } from "../libs/ai_platforms.js";
import { getGemAiAnalysisSetting } from "../db/gem_ai_analysis_settings.js";
import { getAllGemTenderAiAnalysisRunsByTenderId } from "../db/gem_tender_ai_analysis_runs.js";
import { toPublicGemAiAnalysisSettings } from "../services/gem_ai_analysis.js";
import { describePhone } from "../libs/phone.js";
import { checkGemTenderAiCriteria, isGemTenderAiAnalysisDone } from "../libs/gem_ai_analysis.js";
import { getAllGemTenderEmailsByTenderId } from "../db/gem_tender_emails.js";
import { getSmtpAccountsForTenderEmail } from "../services/gem_tender_emails.js";
import { canUseJobs } from "../services/jobs.js";
import {
    attachViewersToServers,
    canAdvanceServers,
    canUseServers,
    getLoginActiveUsersForViewerPicker,
    getServersForUser,
    userCanAccessServerDetail,
    userCanConfigureServerAlerts,
} from "../services/servers.js";
import { getAllServerViewersByServerId } from "../db/server_viewers.js";
import { canUseCrm } from "../services/crm.js";
import {
    canUseSuppliers,
    getSupplierDetail,
    getSuppliersForPage,
} from "../services/suppliers.js";
import { getAllSupplierCategories } from "../db/supplier_categories.js";
import { getAllSupplierSubcategories } from "../db/supplier_subcategories.js";
import { getAllLeads } from "../db/leads.js";
import { getLeadDetail } from "../services/leads.js";
import { getAllLeadNotesByLeadId } from "../db/lead_notes.js";
import { getLeadCommunicationsWithAttachments } from "../services/lead_communications.js";
import { getAllConsultationTopics } from "../db/consultation_topics.js";
import { getAllConsultationSlots } from "../db/consultation_slots.js";
import { getAllConsultationBookings } from "../db/consultation_bookings.js";
import { getConsultationSettings } from "../db/consultation_settings.js";
import { getAllCrmCountries } from "../db/crm_countries.js";
import { getAllCrmStates } from "../db/crm_states.js";
import { getAllCrmDomains } from "../db/crm_domains.js";
import { getAllCrmProducts } from "../db/crm_products.js";
import {
    getActiveJobPositions,
    getAllJobPositions,
    getJobPositionById,
} from "../db/job_positions.js";
import {
    getJobApplicantById,
    getJobApplicantsByJobPositionId,
} from "../db/job_applicants.js";
import { getJobApplicantInterviewsByApplicantId } from "../db/job_applicant_interviews.js";
import { getMaxRequestBodySize } from "../libs/upload_limits.js";
import {
    CONTRACT_BROKEN_BY,
    CONTRACT_BROKEN_BY_LABELS,
    GEM_TENDER_CATEGORY_KIND_LABELS,
    GEM_TENDER_ELIGIBILITY_CHOICE_LABELS,
    GEM_TENDER_FILING_MIN_DOCUMENTS,
    GEM_TENDER_PIPELINE_STAGES,
    GEM_TENDER_PRIORITY_LABELS,
    GEM_TENDER_EMAIL_DEFAULT_CC,
    GEM_TENDER_STAGE_LABELS,
    GEM_TENDER_LOCK_MESSAGES,
    INQUIRY_FOLLOWUP_DAY_OFFSETS,
    INQUIRY_SOURCE_LABELS,
    INQUIRY_STATE_LABELS,
    CONSULTATION_STATUSES,
    CONSULTATION_STATUS_LABELS,
    LEAD_COMMUNICATION_CHANNELS,
    LEAD_COMMUNICATION_CHANNEL_LABELS,
    LEAD_EMAIL_KINDS,
    LEAD_EMAIL_KIND_LABELS,
    TASK_PRIORITIES,
    TASK_PRIORITY_LABELS,
    TASK_STATE_LABELS,
    TASK_STATES,
    USER_LOGIN_EMAIL_LABELS,
    USER_LOGIN_EMAILS,
    USER_LOGIN_METHOD_LABELS,
    USER_LOGIN_METHODS,
} from "../constants.js";
import {
    getAllTasks,
    getTaskById,
    getTasksByInvoiceItemIds,
    getTasksByProjectId,
} from "../db/tasks.js";
import { getAllTaskActivitiesByTaskId } from "../db/task_activities.js";
import { getAllTaskAttachmentsByTaskId } from "../db/task_attachments.js";
import { getAllTaskCommentsByTaskId } from "../db/task_comments.js";
import { buildSprintBurnReport, buildTaskReport } from "../services/task_report.js";
import { countPendingTasksForUser } from "../libs/task_workflow.js";
import {
    addIstCalendarDays,
    buildSprintWeekOptions,
    getIstDate,
    getIstMonthBounds,
    getMondayDate,
    getSundayDate,
    parseQueryDate,
} from "../libs/date.js";

function defaultDateRangeDays({ daysAhead = 7 } = {}) {
    const todayIst = getIstDate();
    if (!todayIst) {
        return { from: null, to: null };
    }
    return {
        from: todayIst,
        to: addIstCalendarDays(todayIst, daysAhead) || todayIst,
    };
}

function defaultDateRangeLookingBack({ daysBack = 30 } = {}) {
    const todayIst = getIstDate();
    if (!todayIst) {
        return { from: null, to: null };
    }
    return {
        from: addIstCalendarDays(todayIst, -Math.abs(daysBack)) || todayIst,
        to: todayIst,
    };
}
import { formatContractCreatedOn } from "../libs/contractor.js";
import { isContractSigned } from "../services/contracts.js";
import { getEntityComments } from "../services/entity_comments.js";

const { SERVICES } = CONSTANTS.SAAS;
const sharedAssetsDirectory = join(import.meta.dir, "../templates/assets");

async function getSharedAssetDataUri({ fileName, mimeType }) {
    const fileBytes = Buffer.from(
        await Bun.file(join(sharedAssetsDirectory, fileName)).arrayBuffer(),
    ).toString("base64");
    return `data:${mimeType};base64,${fileBytes}`;
}

export const uiRoutes = new Elysia()
    .get("/", ({ render }) => render("index"))
    .get("/consultation", ({ render }) =>
        render("consultation", {
            title: "Free Consultation — HammerByte",
        }),
    )
    .get("/careers", async ({ render }) =>
        render("careers", {
            title: "Careers — HammerByte",
            jobs: await getActiveJobPositions(),
        }),
    )
    .get("/careers/:id/apply", async ({ render, params, redirect }) => {
        const job = await getJobPositionById({ id: Number(params.id) });
        if (!job || !job.active) {
            return redirect("/not-found");
        }
        return render("career-apply", {
            title: `Apply — ${job.title} — HammerByte`,
            job,
            maxRequestBodySize: getMaxRequestBodySize(),
        });
    })
    .get("/careers/:id", async ({ render, params, redirect }) => {
        const job = await getJobPositionById({ id: Number(params.id) });
        if (!job || !job.active) {
            return redirect("/not-found");
        }
        return render("career", {
            title: `${job.title} — Careers — HammerByte`,
            job,
        });
    })
    .get("/products/your-institute", ({ render }) => render("products-your-institute"))
    .get("/favicon.ico", () => Bun.file(join(import.meta.dir, "../public/favicon.ico")))
    .get("/apple-touch-icon.png", () =>
        Bun.file(join(import.meta.dir, "../public/images/apple-touch-icon.png")),
    )
    .get("/robots.txt", () => Bun.file(join(import.meta.dir, "../public/robots.txt")))
    .get("/sitemap.xml", () => Bun.file(join(import.meta.dir, "../public/sitemap.xml")))
    .get("/llms.txt", () => Bun.file(join(import.meta.dir, "../public/llms.txt")))
    .get("/llms-full.txt", () => Bun.file(join(import.meta.dir, "../public/llms-full.txt")))
    .get("/privacy", () => Bun.file(join(import.meta.dir, "../public/privacy.html")))
    .get("/data-deletion", () => Bun.file(join(import.meta.dir, "../public/data-deletion.html")))
    .get("/login", async ({ render, cookie, redirect }) => {
        if (await getCurrentUser({ cookie })) {
            return redirect("/app");
        }

        return render("login", {
            title: "Login — HammerByte",
        });
    })
    .get("/not-found", ({ render }) =>
        render("not_found", {
            title: "Not Found — HammerByte",
        }),
    )
    .get("/contracts/:signing_code/sign", async ({ params, render, redirect }) => {
        const contract = await getContractBySigningCode({
            signing_code: params.signing_code,
        });
        if (!contract) {
            return redirect("/not-found");
        }

        const contractClauses = await getContractClausesByContractId({
            contract_id: contract.id,
        });
        const clauseSubclauses = await getClauseSubclausesByContractId({
            contract_id: contract.id,
        });
        const requiredAttachments = await getContractRequiredAttachmentsByContractId({
            contract_id: contract.id,
        });
        const isSigned = isContractSigned(requiredAttachments);

        const contractorName =
            contract.full_name || contract.company || "";

        const selfieAttachment = requiredAttachments.find(
            (required) =>
                String(required.title || "").toLowerCase() === "selfie" && required.media_id,
        )?.media_id;
        const signatureAttachment = requiredAttachments.find(
            (required) =>
                String(required.title || "").toLowerCase() === "signature" && required.media_id,
        )?.media_id;

        return render("sign-contract", {
            title: `Contract — ${contractorName}`,
            maxRequestBodySize: getMaxRequestBodySize(),
            header_image_src: await getSharedAssetDataUri({
                fileName: "header.png",
                mimeType: "image/png",
            }),
            stamp_image_src: await getSharedAssetDataUri({
                fileName: "stamp.png",
                mimeType: "image/png",
            }),
            signature_image_src: await getSharedAssetDataUri({
                fileName: "signature.png",
                mimeType: "image/png",
            }),
            footer_image_src: await getSharedAssetDataUri({
                fileName: "footer.png",
                mimeType: "image/png",
            }),
            is_signed: isSigned,
            required_attachments: requiredAttachments,
            contract: {
                contractor_name: contractorName,
                created_on: formatContractCreatedOn(contract.created_on),
                signing_code: contract.signing_code,
                selfie_src: selfieAttachment
                    ? `/api/contracts/media/${selfieAttachment}`
                    : null,
                signature_src: signatureAttachment
                    ? `/api/contracts/media/${signatureAttachment}`
                    : null,
            },
            clauses: contractClauses.map((contractClause) => ({
                ...contractClause,
                subclauses: clauseSubclauses.filter(
                    (clauseSubclause) => clauseSubclause.clause_id === contractClause.id,
                ),
            })),
        });
    })
    .guard({ beforeHandle: [requireSession] }, (app) =>
        app
            .derive(async ({ cookie }) => ({
                session: await getCurrentUser({ cookie }),
            }))
            .get("/app", async ({ render, session }) => {
                const allTasks = await getAllTasks();
                const pendingTaskCount = countPendingTasksForUser({
                    tasks: allTasks,
                    userId: session?.id,
                });
                return render(
                    "app",
                    appPage(session, {
                        title: "App — HammerByte",
                        pendingTaskCount,
                    }),
                );
            })
            .get("/app/saas", ({ render, session, redirect }) => {
                const authorities = session?.authorities ?? [];
                const canSee =
                    authorities.includes("USE_PAGE_APPLICATIONS") ||
                    authorities.includes("USE_PAGE_SERVICES");
                if (!canSee && !session?.super_admin) {
                    return redirect("/app");
                }
                return render(
                    "saas",
                    appPage(session, {
                        title: "SaaS — HammerByte",
                    }),
                );
            })
            .get("/app/configuration", ({ render, session, redirect }) => {
                const authorities = session?.authorities ?? [];
                const canSee =
                    authorities.includes("USE_PAGE_ROLES") ||
                    authorities.includes("USE_PAGE_AUTHORITIES") ||
                    authorities.includes("USE_PAGE_AI_RULE_ENGINE") ||
                    authorities.includes("USE_PAGE_AI_PLATFORMS");
                if (!canSee && !session?.super_admin) {
                    return redirect("/app");
                }
                return render(
                    "configuration",
                    appPage(session, {
                        title: "Configuration — HammerByte",
                    }),
                );
            })
            .get("/app/applications", async ({ render, session }) =>
                render("applications", appPage(session, {
                    title: "Applications — HammerByte",
                    applications: await getAllProjectApplications(),
                })),
            )
            .get("/app/applications/:id", async ({ render, session, params, redirect }) => {
                const application = await getProjectApplicationById({ id: params.id });
                if (!application) {
                    return redirect("/not-found");
                }

                const linkedServices = await getAllApplicationServicesByApplicationId({
                    application_id: application.id,
                });
                const linkedServiceIds = new Set(
                    linkedServices.map((service) => service.service_id),
                );
                const availableServices = (await getAllServices()).filter(
                    (service) => !linkedServiceIds.has(service.id),
                );

                return render("application", appPage(session, {
                    title: `Application — ${application.title}`,
                    application,
                    customerProjects: await getAllCustomerProjects(),
                    services: linkedServices,
                    availableServices,
                }));
            })
            .get(
                "/app/application-services/:id",
                async ({ render, session, params, query, redirect }) => {
                    const applicationService = await getApplicationServiceById({
                        id: params.id,
                    });
                    if (!applicationService) {
                        return redirect("/not-found");
                    }

                    const application = await getProjectApplicationById({
                        id: applicationService.application_id,
                    });
                    if (!application) {
                        return redirect("/not-found");
                    }

                    const todayIst = getIstDate() || "";
                    const parsedMonth = Number(query.month);
                    const parsedYear = Number(query.year);
                    const month =
                        Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12
                            ? parsedMonth
                            : Number(todayIst.slice(5, 7)) || 1;
                    const year =
                        Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100
                            ? parsedYear
                            : Number(todayIst.slice(0, 4)) || new Date().getFullYear();

                    let usage = [];
                    let usageKind = null;

                    if (applicationService.title === SERVICES.MAILER) {
                        usageKind = SERVICES.MAILER;
                        usage = await getMailsByApplicationServiceId({
                            application_service_id: applicationService.id,
                            month,
                            year,
                        });
                    }

                    return render("application-service", appPage(session, {
                        title: `Usage — ${applicationService.title}`,
                        application,
                        applicationService,
                        usage,
                        usageKind,
                        month,
                        year,
                    }));
                },
            )
            .get("/app/services", async ({ render, session }) =>
                render("services", appPage(session, {
                    title: "Services — HammerByte",
                    services: await getAllServices(),
                })),
            )
            .get("/app/projects", async ({ render, session }) =>
                render("projects", appPage(session, {
                    title: "Projects — HammerByte",
                    projects: await getAllCustomerProjects(),
                })),
            )
            .get("/app/projects/:id", async ({ render, session, params, query, redirect }) => {
                const customerProject = await getCustomerProjectById({
                    id: params.id,
                });
                if (!customerProject) {
                    return redirect("/not-found");
                }

                const customer = await getCustomerById({ id: customerProject.customer_id });
                if (!customer) {
                    return redirect("/not-found");
                }

                const monthBounds = getIstMonthBounds();
                const defaultStart = monthBounds.from;
                const defaultEnd = monthBounds.to || getIstDate();

                const start =
                    parseQueryDate(query.start) || defaultStart;
                const end =
                    parseQueryDate(query.end) || defaultEnd;

                const rangeStart = start <= end ? start : end;
                const rangeEnd = start <= end ? end : start;

                return render("project", appPage(session, await resolveProps({
                    title: `Project — ${customerProject.title}`,
                    customer,
                    customerProject,
                    projectTasks: getTasksByProjectId({
                        project_id: customerProject.id,
                    }),
                    applications: getProjectApplicationsByProjectId({
                        project_id: customerProject.id,
                    }),
                    invoices: getCustomerInvoicesByProjectId({
                        project_id: customerProject.id,
                        start: rangeStart,
                        end: rangeEnd,
                    }),
                    projectExpenses: getExpensesByProjectId({
                        project_id: customerProject.id,
                    }),
                    start: rangeStart,
                    end: rangeEnd,
                    canManageInvoices: canManageInvoices(session),
                    TASK_STATE_LABELS,
                    entityComments: getEntityComments({
                        entity_type: "project",
                        entity_id: customerProject.id,
                    }),
                })));
            })
            .get("/app/tasks", async ({ render, session }) => {
                const allTasks = await getAllTasks();
                const sprintTasks = allTasks.filter((task) => {
                    const week = task.sprint_week_start
                        ? String(task.sprint_week_start).slice(0, 10)
                        : "";
                    const state = task.state || TASK_STATES.BACKLOG;
                    return !!week && state !== TASK_STATES.BACKLOG;
                });

                return render("tasks", appPage(session, await resolveProps({
                    title: "Tasks — HammerByte",
                    userId: session?.id,
                    isTaskAdmin:
                        !!session?.super_admin ||
                        (Array.isArray(session?.roles) && session.roles.includes("ADMIN")),
                    tasks: sprintTasks,
                    users: getLoginActiveUsers(),
                    projects: getAllCustomerProjects(),
                    sprintWeekOptions: buildSprintWeekOptions(),
                    TASK_STATES,
                    TASK_STATE_LABELS,
                    TASK_PRIORITIES,
                    TASK_PRIORITY_LABELS,
                })));
            })
            .get("/app/tasks/backlog", async ({ render, session }) => {
                const allTasks = await getAllTasks();
                const backlogTasks = allTasks.filter((task) => {
                    const week = task.sprint_week_start
                        ? String(task.sprint_week_start).slice(0, 10)
                        : "";
                    const state = task.state || TASK_STATES.BACKLOG;
                    return !week || state === TASK_STATES.BACKLOG;
                });

                return render("tasks-backlog", appPage(session, await resolveProps({
                    title: "Backlog — Tasks — HammerByte",
                    userId: session?.id,
                    isTaskAdmin:
                        !!session?.super_admin ||
                        (Array.isArray(session?.roles) && session.roles.includes("ADMIN")),
                    tasks: backlogTasks,
                    users: getLoginActiveUsers(),
                    projects: getAllCustomerProjects(),
                    sprintWeekOptions: buildSprintWeekOptions(),
                    TASK_STATES,
                    TASK_STATE_LABELS,
                    TASK_PRIORITIES,
                    TASK_PRIORITY_LABELS,
                })));
            })
            .get("/app/tasks/report", async ({ render, session, query }) => {
                const defaults = defaultDateRangeLookingBack({ daysBack: 30 });
                const from = parseQueryDate(query.from) || defaults.from;
                const to = parseQueryDate(query.to) || defaults.to;

                const rangeFrom = from <= to ? from : to;
                const rangeTo = from <= to ? to : from;

                const report = await buildTaskReport({
                    from: rangeFrom,
                    to: rangeTo,
                });

                return render("tasks-report", appPage(session, await resolveProps({
                    title: "Tasks report — HammerByte",
                    from: rangeFrom,
                    to: rangeTo,
                    report,
                    users: getLoginActiveUsers(),
                    projects: getAllCustomerProjects(),
                    TASK_STATE_LABELS,
                })));
            })
            .get("/app/tasks/sprint-report", async ({ render, session, query }) => {
                const requestedWeek =
                    parseQueryDate(query.week) || getIstDate();
                const weekStart = getMondayDate(requestedWeek) || getMondayDate();
                const weekEnd = getSundayDate(weekStart);
                const report = await buildSprintBurnReport({ weekStart });

                return render("tasks-sprint-report", appPage(session, {
                    title: "Sprint burn report — HammerByte",
                    weekStart,
                    weekEnd,
                    report,
                    TASK_STATE_LABELS,
                }));
            })
            .get("/app/tasks/:id", async ({ render, session, params, redirect }) => {
                const task = await getTaskById({ id: params.id });
                if (!task) {
                    return redirect("/not-found");
                }

                const isTaskAdmin =
                    !!session?.super_admin ||
                    (Array.isArray(session?.roles) && session.roles.includes("ADMIN"));
                const sessionUserId = Number(session?.id || 0);
                const canMoveTask =
                    isTaskAdmin ||
                    (sessionUserId >= 1 &&
                        (sessionUserId === Number(task.assignee_user_id) ||
                            sessionUserId === Number(task.reviewer_user_id)));

                const projectInvoices = (
                    task.project_id
                        ? await getCustomerInvoicesByProjectId({ project_id: task.project_id })
                        : []
                ).filter(isInvoiceOpenForTaskAdd);

                const taskSprintWeek = task.sprint_week_start
                    ? String(task.sprint_week_start).slice(0, 10)
                    : "";

                return render("task", appPage(session, await resolveProps({
                    title: `${task.title} — Tasks — HammerByte`,
                    task,
                    userId: session?.id,
                    isTaskAdmin,
                    canManageInvoices: canManageInvoices(session),
                    canMoveTask,
                    users: getLoginActiveUsers(),
                    projects: getAllCustomerProjects(),
                    projectInvoices,
                    comments: getAllTaskCommentsByTaskId({ task_id: task.id }),
                    attachments: getAllTaskAttachmentsByTaskId({ task_id: task.id }),
                    activities: getAllTaskActivitiesByTaskId({ task_id: task.id }),
                    sprintWeekOptions: buildSprintWeekOptions({
                        include: taskSprintWeek ? [taskSprintWeek] : [],
                    }),
                    TASK_STATES,
                    TASK_STATE_LABELS,
                    TASK_PRIORITIES,
                    TASK_PRIORITY_LABELS,
                })));
            })
            .get("/app/project-documents/:projectId", async ({ render, session, params, redirect }) => {
                const customerProject = await getCustomerProjectById({
                    id: params.projectId,
                });
                if (!customerProject) {
                    return redirect("/not-found");
                }

                const customer = await getCustomerById({ id: customerProject.customer_id });
                if (!customer) {
                    return redirect("/not-found");
                }

                return render("project-documents", appPage(session, {
                    title: `Documents — ${customerProject.title}`,
                    customer,
                    customerProject,
                    documents: await getProjectDocumentsByProjectId({
                        project_id: customerProject.id,
                    }),
                }));
            })
            .get("/app/internal-documents", async ({ render, session, redirect }) => {
                if (
                    !canManageInternalDocuments({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                return render(
                    "internal-documents",
                    appPage(session, {
                        title: "Internal Documents — HammerByte",
                        documents: await getAllInternalDocuments(),
                    }),
                );
            })
            .get("/app/jobs", async ({ render, session, redirect }) => {
                if (
                    !canUseJobs({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                return render(
                    "jobs",
                    appPage(session, {
                        title: "Jobs — HammerByte",
                        jobs: await getAllJobPositions(),
                    }),
                );
            })
            .get("/app/jobs/:id", async ({ render, session, params, redirect }) => {
                if (
                    !canUseJobs({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                const job = await getJobPositionById({ id: Number(params.id) });
                if (!job) {
                    return redirect("/not-found");
                }
                return render(
                    "job",
                    appPage(session, {
                        title: `${job.title} — Jobs — HammerByte`,
                        job,
                        applicants: await getJobApplicantsByJobPositionId({
                            job_position_id: job.id,
                        }),
                    }),
                );
            })
            .get("/app/job-applications/:id", async ({ render, session, params, redirect }) => {
                if (
                    !canUseJobs({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                const applicant = await getJobApplicantById({ id: Number(params.id) });
                if (!applicant) {
                    return redirect("/not-found");
                }
                return render(
                    "job-application",
                    appPage(session, await resolveProps({
                        title: `${applicant.full_name} — Jobs — HammerByte`,
                        applicant,
                        interviews: getJobApplicantInterviewsByApplicantId({
                            job_applicant_id: applicant.id,
                        }),
                        users: getAllUsers(),
                        entityComments: getEntityComments({
                            entity_type: "job_application",
                            entity_id: applicant.id,
                        }),
                    })),
                );
            })
            .get("/app/servers", async ({ render, session, redirect }) => {
                if (!canUseServers(session)) {
                    return redirect("/app");
                }
                const advance = canAdvanceServers(session);
                const servers = await attachViewersToServers(await getServersForUser(session));
                return render("servers", appPage(session, await resolveProps({
                    title: "Servers — HammerByte",
                    servers,
                    projects: getAllCustomerProjects(),
                    canAdvanceServers: advance,
                    viewerUsers: advance ? getLoginActiveUsersForViewerPicker() : [],
                })));
            })
            .get("/app/servers/:id", async ({ render, session, params, redirect, query }) => {
                if (!canUseServers(session)) {
                    return redirect("/app");
                }
                const server = await getServerById({ id: Number(params.id) });
                if (!server) {
                    return redirect("/not-found");
                }
                if (!(await userCanAccessServerDetail({ currentUser: session, server }))) {
                    return redirect("/not-found");
                }
                const monthBounds = getIstMonthBounds();
                const defaultStart = monthBounds.from;
                const defaultEnd = getIstDate();
                const start = parseQueryDate(query.start) || defaultStart;
                const end = parseQueryDate(query.end) || defaultEnd;
                const alertLogStart = start <= end ? start : end;
                const alertLogEnd = start <= end ? end : start;
                const canConfigureAlerts = await userCanConfigureServerAlerts({
                    currentUser: session,
                    server,
                });
                const viewers = await getAllServerViewersByServerId({ server_id: server.id });
                return render("server", appPage(session, await resolveProps({
                    title: `${server.name} — Servers — HammerByte`,
                    projects: getAllCustomerProjects(),
                    ...(await buildServerPageData(server, { alertLogStart, alertLogEnd })),
                    entityComments: getEntityComments({
                        entity_type: "server",
                        entity_id: server.id,
                    }),
                    canAdvanceServers: canAdvanceServers(session),
                    canConfigureAlerts,
                    serverViewers: viewers,
                })));
            })
            .get("/app/expenses", async ({ render, session, query }) => {
                const monthBounds = getIstMonthBounds();
                const defaultStart = monthBounds.from;
                const defaultEnd = getIstDate();

                const start =
                    parseQueryDate(query.start) || defaultStart;
                const end =
                    parseQueryDate(query.end) || defaultEnd;

                const rangeStart = start <= end ? start : end;
                const rangeEnd = start <= end ? end : start;
                const expenses = await getExpensesByDateRange({
                    start: rangeStart,
                    end: rangeEnd,
                });
                let nonLoanedAmount = 0;
                let loanedAmount = 0;
                for (const expense of expenses) {
                    const amount = Number(expense.amount || 0);
                    if (expense.loaned) {
                        loanedAmount += amount;
                    } else {
                        nonLoanedAmount += amount;
                    }
                }

                return render("expenses", appPage(session, {
                    title: "Expenses — HammerByte",
                    expenses,
                    projects: await getAllCustomerProjects(),
                    start: rangeStart,
                    end: rangeEnd,
                    nonLoanedAmount,
                    loanedAmount,
                    itemCount: expenses.length,
                }));
            })
            .get("/app/revenue", async ({ render, session, query }) => {
                const monthBounds = getIstMonthBounds();
                const defaultStart = monthBounds.from;
                const defaultEnd = getIstDate();

                const start =
                    parseQueryDate(query.start) || defaultStart;
                const end =
                    parseQueryDate(query.end) || defaultEnd;

                const rangeStart = start <= end ? start : end;
                const rangeEnd = start <= end ? end : start;

                const payments = await getInvoicePaymentsByCreatedOnRange({
                    start: rangeStart,
                    end: rangeEnd,
                });
                const expenses = await getExpensesByCreatedOnRange({
                    start: rangeStart,
                    end: rangeEnd,
                });
                const paymentsTotal = payments.reduce(
                    (sum, row) => sum + Number(row.amount || 0) + Number(row.gst || 0),
                    0,
                );
                const expensesTotal = expenses.reduce(
                    (sum, expense) => sum + Number(expense.amount || 0),
                    0,
                );
                const loanedAmount = expenses.reduce(
                    (sum, expense) =>
                        expense.loaned ? sum + Number(expense.amount || 0) : sum,
                    0,
                );

                return render("revenue", appPage(session, {
                    title: "Revenue — HammerByte",
                    payments,
                    expenses,
                    start: rangeStart,
                    end: rangeEnd,
                    paymentsTotal,
                    expensesTotal,
                    loanedAmount,
                    net: paymentsTotal - expensesTotal,
                }));
            })
            .get("/app/customers", async ({ render, session }) =>
                render("customers", appPage(session, {
                    title: "Customers — HammerByte",
                    customers: await getAllCustomers(),
                })),
            )
            .get("/app/customers/:id", async ({ render, session, params, redirect }) => {
                const customer = await getCustomerById({ id: params.id });
                if (!customer) {
                    return redirect("/not-found");
                }

                const [customerPhones, customerEmails, customerProjects] = await Promise.all([
                    getCustomerPhonesByCustomerId({ customer_id: customer.id }),
                    getCustomerEmailsByCustomerId({ customer_id: customer.id }),
                    getCustomerProjectsByCustomerId({ customer_id: customer.id }),
                ]);

                return render("customer", appPage(session, {
                    title: `Customer — ${customer.full_name}`,
                    customer,
                    customerPhones,
                    customerEmails,
                    customerProjects,
                    entityComments: await getEntityComments({
                        entity_type: "customer",
                        entity_id: customer.id,
                    }),
                }));
            })
            .get("/app/invoices", async ({ render, session, redirect }) => {
                if (!canUseInvoices(session)) {
                    return redirect("/app");
                }
                return render("invoices", appPage(session, await resolveProps({
                    title: "Invoices — HammerByte",
                    invoices: getAllCustomerInvoices(),
                    customers: getAllCustomers(),
                    customerProjects: getAllCustomerProjects(),
                    canManageInvoices: canManageInvoices(session),
                })));
            })
            .get("/app/invoices/:id", async ({ render, session, params, redirect }) => {
                if (!canUseInvoices(session)) {
                    return redirect("/app");
                }

                const invoice = await getCustomerInvoiceById({ id: params.id });
                if (!invoice) {
                    return redirect("/not-found");
                }

                const invoiceItems = await getInvoiceItemsByCustomerInvoiceId({
                    customer_invoice_id: invoice.id,
                });
                const linkedTasks = await getTasksByInvoiceItemIds({
                    invoice_item_ids: invoiceItems.map((item) => item.id),
                });
                const taskIdByItemId = new Map(
                    linkedTasks.map((task) => [Number(task.invoice_item_id), task.id]),
                );
                const items = invoiceItems.map((item) => ({
                    ...item,
                    task_id: taskIdByItemId.get(Number(item.id)) || null,
                }));

                const reminderEmail = await buildCustomerInvoiceReminderEmail({ invoice });
                const invoicePage = appPage(session, await resolveProps({
                    invoice,
                    items,
                    payments: getInvoicePaymentsByCustomerInvoiceId({
                        customer_invoice_id: invoice.id,
                    }),
                    customerEmails: getCustomerEmailsByCustomerId({
                        customer_id: invoice.customer_id,
                    }),
                    reminderPreview: {
                        subject: reminderEmail.subject,
                        bodyHtml: reminderEmail.bodyHtml,
                        pdfFileName: reminderEmail.pdfFileName,
                    },
                    canManageInvoices: canManageInvoices(session),
                }));

                return render("invoice", {
                    ...invoicePage,
                    title: `${invoice.hbt_sequence != null ? "Invoice" : "Proforma"} ${invoicePage.resolveInvoiceNumber({
                        hbt_sequence: invoice.hbt_sequence,
                        id: invoice.id,
                    })}`,
                    entityComments: await getEntityComments({
                        entity_type: "invoice",
                        entity_id: invoice.id,
                    }),
                });
            })
            .get("/app/service-usage", async ({ render, session, query, redirect }) => {
                if (!canManageInvoices(session)) {
                    return redirect("/app");
                }

                const monthBounds = getIstMonthBounds();
                const start = parseQueryDate(query.start) || monthBounds.from;
                const end = parseQueryDate(query.end) || getIstDate();
                const rangeStart = start <= end ? start : end;
                const rangeEnd = start <= end ? end : start;

                const customerProjects = await getAllCustomerProjects();
                const selectedProject =
                    customerProjects.find((project) => project.id === Number(query.project_id)) ||
                    null;

                const serviceUsages = selectedProject
                    ? await getServiceUsagesForProject({
                          project_id: selectedProject.id,
                          start_date: rangeStart,
                          end_date: rangeEnd,
                      })
                    : [];
                const proformas = selectedProject
                    ? (
                          await getCustomerInvoicesByProjectId({ project_id: selectedProject.id })
                      ).filter((invoice) => invoice.hbt_sequence == null)
                    : [];

                return render("service-usage", appPage(session, {
                    title: "Add service usage — HammerByte",
                    customerProjects,
                    selectedProject,
                    serviceUsages,
                    proformas,
                    start: rangeStart,
                    end: rangeEnd,
                }));
            })
            .get("/app/inquiries", async ({ render, session, query }) => {
                const defaults = defaultDateRangeLookingBack({ daysBack: 30 });
                const from = parseQueryDate(query.from) || defaults.from;
                const to = parseQueryDate(query.to) || defaults.to;
                const rangeFrom = from <= to ? from : to;
                const rangeTo = from <= to ? to : from;

                return render("inquiries", appPage(session, await resolveProps({
                    title: "Inquiries — HammerByte",
                    from: rangeFrom,
                    to: rangeTo,
                    userId: session?.id,
                    users: getAllUsers(),
                    inquiries: getAllInquiries({
                        from: rangeFrom,
                        to: rangeTo,
                    }),
                    INQUIRY_STATE_LABELS,
                    INQUIRY_SOURCE_LABELS,
                    INQUIRY_FOLLOWUP_DAY_OFFSETS,
                })));
            })
            .get("/app/crm", async ({ render, session, redirect }) => {
                if (
                    !canUseCrm({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                return render(
                    "crm-hub",
                    appPage(session, {
                        title: "CRM — HammerByte",
                    }),
                );
            })
            .get("/app/crm/leads-hub", async ({ render, session, redirect }) => {
                if (
                    !canUseCrm({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                return render(
                    "crm-leads-hub",
                    appPage(session, {
                        title: "Leads — CRM — HammerByte",
                    }),
                );
            })
            .get("/app/crm/consultations-hub", async ({ render, session, redirect }) => {
                if (
                    !canUseCrm({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                return render(
                    "crm-consultations-hub",
                    appPage(session, {
                        title: "Consultations — CRM — HammerByte",
                    }),
                );
            })
            .get("/app/crm/configs", async ({ render, session, redirect }) => {
                if (
                    !canUseCrm({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }

                const countries = await getAllCrmCountries();
                const states = await getAllCrmStates();
                const statesByCountry = {};
                for (const state of states) {
                    const key = String(state.country_id);
                    if (!statesByCountry[key]) {
                        statesByCountry[key] = [];
                    }
                    statesByCountry[key].push(state);
                }

                return render(
                    "crm-configs",
                    appPage(session, await resolveProps({
                        title: "Configs — CRM — HammerByte",
                        countries,
                        statesByCountry,
                        domains: getAllCrmDomains(),
                        products: getAllCrmProducts(),
                    })),
                );
            })
            .get("/app/crm/leads", async ({ render, session, redirect, query }) => {
                if (
                    !canUseCrm({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }

                const today = getIstDate();
                const from = parseQueryDate(query.from) || today;
                const to = parseQueryDate(query.to) || today;
                const rangeFrom = from <= to ? from : to;
                const rangeTo = from <= to ? to : from;

                return render(
                    "crm-leads",
                    appPage(session, await resolveProps({
                        title: "Leads — CRM — HammerByte",
                        from: rangeFrom,
                        to: rangeTo,
                        leads: getAllLeads({
                            from: rangeFrom,
                            to: rangeTo,
                        }),
                        crmCountries: getAllCrmCountries({ active_only: true }),
                        crmStates: getAllCrmStates({ active_only: true }),
                        crmDomains: getAllCrmDomains({ active_only: true }),
                        crmProducts: getAllCrmProducts({ active_only: true }),
                        LEAD_EMAIL_KINDS,
                        LEAD_EMAIL_KIND_LABELS,
                    })),
                );
            })
            .get("/app/crm/leads/:id", async ({ render, session, redirect, params }) => {
                if (
                    !canUseCrm({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }

                const lead = await getLeadDetail({ lead_id: params.id });
                if (!lead) {
                    return redirect("/not-found");
                }

                const communications = await getLeadCommunicationsWithAttachments({
                    lead_id: lead.id,
                });
                const smsCommunications = communications.filter(
                    (row) => row.channel === LEAD_COMMUNICATION_CHANNELS.SMS,
                );
                const emailCommunications = communications.filter(
                    (row) => row.channel === LEAD_COMMUNICATION_CHANNELS.EMAIL,
                );
                return render(
                    "crm-lead",
                    appPage(session, await resolveProps({
                        title: `${lead.full_name} — CRM — HammerByte`,
                        lead,
                        notes: getAllLeadNotesByLeadId({ lead_id: lead.id }),
                        smsCommunications,
                        emailCommunications,
                        LEAD_EMAIL_KINDS,
                        LEAD_EMAIL_KIND_LABELS,
                        LEAD_COMMUNICATION_CHANNEL_LABELS,
                        crmCountries: getAllCrmCountries({ active_only: true }),
                        crmStates: getAllCrmStates({ active_only: true }),
                        crmDomains: getAllCrmDomains({ active_only: true }),
                        crmProducts: getAllCrmProducts({ active_only: true }),
                        currentUserId: session?.id,
                        currentUserEmail: session?.email || "",
                    })),
                );
            })
            .get("/app/crm/consultation-topics", async ({ session, redirect }) => {
                if (
                    !canUseCrm({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                return redirect("/app/crm/consultation-settings?tab=topics");
            })
            .get("/app/crm/consultation-slots", async ({ session, redirect, query }) => {
                if (
                    !canUseCrm({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                const params = new URLSearchParams({ tab: "slots" });
                if (query?.from) params.set("from", String(query.from));
                if (query?.to) params.set("to", String(query.to));
                return redirect(`/app/crm/consultation-settings?${params.toString()}`);
            })
            .get("/app/crm/consultations", async ({ render, session, redirect, query }) => {
                if (
                    !canUseCrm({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                const defaults = defaultDateRangeLookingBack({ daysBack: 7 });
                const ahead = defaultDateRangeDays({ daysAhead: 30 });
                const from = parseQueryDate(query.from) || defaults.from;
                const to = parseQueryDate(query.to) || ahead.to;
                const rangeFrom = from <= to ? from : to;
                const rangeTo = from <= to ? to : from;
                return render(
                    "crm-consultations",
                    appPage(session, {
                        title: "Consultation bookings — CRM — HammerByte",
                        from: rangeFrom,
                        to: rangeTo,
                        bookings: await getAllConsultationBookings({
                            from: rangeFrom,
                            to: rangeTo,
                        }),
                        CONSULTATION_STATUSES,
                        CONSULTATION_STATUS_LABELS,
                        userId: session?.id,
                    }),
                );
            })
            .get("/app/crm/consultation-settings", async ({ render, session, redirect, query }) => {
                if (
                    !canUseCrm({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                const tabRaw = String(query?.tab || "meeting").toLowerCase();
                const tab = ["meeting", "topics", "slots"].includes(tabRaw) ? tabRaw : "meeting";
                const defaults = defaultDateRangeDays({ daysAhead: 14 });
                const from = parseQueryDate(query.from) || defaults.from;
                const to = parseQueryDate(query.to) || defaults.to;
                const rangeFrom = from <= to ? from : to;
                const rangeTo = from <= to ? to : from;
                return render(
                    "crm-consultation-settings",
                    appPage(session, await resolveProps({
                        title: "Consultation settings — CRM — HammerByte",
                        settings: getConsultationSettings(),
                        topics: getAllConsultationTopics(),
                        from: rangeFrom,
                        to: rangeTo,
                        slots: getAllConsultationSlots({
                            from: rangeFrom,
                            to: rangeTo,
                        }),
                        userId: session?.id,
                        tab,
                    })),
                );
            })
            .get("/app/suppliers", async ({ render, session, redirect }) => {
                if (
                    !canUseSuppliers({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                return render(
                    "suppliers-hub",
                    appPage(session, {
                        title: "Suppliers — HammerByte",
                    }),
                );
            })
            .get("/app/suppliers/list", async ({ render, session, redirect }) => {
                if (
                    !canUseSuppliers({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }

                const [suppliers, categories, subcategories] = await Promise.all([
                    getSuppliersForPage(),
                    getAllSupplierCategories(),
                    getAllSupplierSubcategories(),
                ]);

                return render(
                    "suppliers",
                    appPage(session, {
                        title: "Suppliers list — HammerByte",
                        suppliers,
                        categories,
                        subcategories,
                    }),
                );
            })
            .get("/app/suppliers/categorization", async ({ render, session, redirect }) => {
                if (
                    !canUseSuppliers({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }

                const [categories, subcategories] = await Promise.all([
                    getAllSupplierCategories(),
                    getAllSupplierSubcategories(),
                ]);

                return render(
                    "supplier-categorization",
                    appPage(session, {
                        title: "Supplier categorization — HammerByte",
                        categories,
                        subcategories,
                    }),
                );
            })
            .get("/app/suppliers/:id", async ({ render, session, redirect, params }) => {
                if (
                    !canUseSuppliers({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }

                const supplier = await getSupplierDetail({ supplier_id: params.id });
                if (!supplier) {
                    return redirect("/not-found");
                }

                const [categories, subcategories] = await Promise.all([
                    getAllSupplierCategories(),
                    getAllSupplierSubcategories(),
                ]);

                return render(
                    "supplier",
                    appPage(session, {
                        title: `Supplier — ${supplier.name || "Unnamed"}`,
                        supplier,
                        categories,
                        subcategories,
                    }),
                );
            })
            .get("/app/inquiries-report", async ({ render, session, query }) => {
                const defaults = defaultDateRangeLookingBack({ daysBack: 30 });
                const from = parseQueryDate(query.from) || defaults.from;
                const to = parseQueryDate(query.to) || defaults.to;
                const rangeFrom = from <= to ? from : to;
                const rangeTo = from <= to ? to : from;
                const report = await buildInquiryReport({
                    from: rangeFrom,
                    to: rangeTo,
                });

                return render("inquiries-report", appPage(session, {
                    title: "Inquiries report — HammerByte",
                    from: rangeFrom,
                    to: rangeTo,
                    report,
                    INQUIRY_STATE_LABELS,
                }));
            })
            .get("/app/inquiries/:id", async ({ render, session, params, redirect }) => {
                const inquiry = await getInquiryById({ id: params.id });
                if (!inquiry) {
                    return redirect("/not-found");
                }

                return render("inquiry", appPage(session, await resolveProps({
                    title: `Inquiry #${inquiry.id} — HammerByte`,
                    inquiry,
                    userId: session?.id,
                    users: getAllUsers(),
                    notes: getAllInquiryNotesByInquiryId({
                        inquiry_id: inquiry.id,
                    }),
                    followups: getAllInquiryFollowupsByInquiryId({
                        inquiry_id: inquiry.id,
                    }),
                    activities: getAllInquiryActivitiesByInquiryId({
                        inquiry_id: inquiry.id,
                    }),
                    INQUIRY_STATE_LABELS,
                    INQUIRY_SOURCE_LABELS,
                    INQUIRY_FOLLOWUP_DAY_OFFSETS,
                })));
            })
            .get("/app/contracts", async ({ render, session }) =>
                render("contracts", appPage(session, await resolveProps({
                    title: "Contracts — HammerByte",
                    contracts: getAllContracts(),
                    attachments: getAllContractAttachments(),
                }))),
            )
            .get("/app/contracts/:id", async ({ render, session, params, redirect }) => {
                const contract = await getContractById({ id: params.id });
                if (!contract) {
                    return redirect("/not-found");
                }

                const [clauses, subclauses, requiredAttachments] = await Promise.all([
                    getContractClausesByContractId({ contract_id: contract.id }),
                    getClauseSubclausesByContractId({ contract_id: contract.id }),
                    getContractRequiredAttachmentsByContractId({ contract_id: contract.id }),
                ]);
                const contractEmail = String(contract.email || "").trim().toLowerCase();
                const existingUserForEmail = contractEmail
                    ? await getUserByEmail({ email: contractEmail })
                    : null;

                return render("contract", appPage(session, await resolveProps({
                    title: `Contract #${contract.id} — HammerByte`,
                    contract,
                    attachments: getAllContractAttachments(),
                    required_attachments: requiredAttachments,
                    is_signed: isContractSigned(requiredAttachments),
                    user_exists_for_email: !!existingUserForEmail,
                    allRoles: getAllRoles(),
                    USER_LOGIN_METHODS,
                    USER_LOGIN_METHOD_LABELS,
                    USER_LOGIN_EMAILS,
                    USER_LOGIN_EMAIL_LABELS,
                    CONTRACT_BROKEN_BY,
                    CONTRACT_BROKEN_BY_LABELS,
                    clauses: clauses.map((clause) => ({
                        ...clause,
                        subclauses: subclauses.filter(
                            (subclause) => subclause.clause_id === clause.id,
                        ),
                    })),
                    entityComments: getEntityComments({
                        entity_type: "contract",
                        entity_id: contract.id,
                    }),
                })));
            })
            .get("/app/users", async ({ render, session }) =>
                render("users", appPage(session, {
                    title: "Users — HammerByte",
                    users: await getAllUsers(),
                    USER_LOGIN_METHODS,
                    USER_LOGIN_METHOD_LABELS,
                    USER_LOGIN_EMAILS,
                    USER_LOGIN_EMAIL_LABELS,
                })),
            )
            .get("/app/users/:id", async ({ render, session, params, redirect }) => {
                const user = await getUserById({ id: Number(params.id) });
                if (!user) {
                    return redirect("/not-found");
                }
                const contracts = await getContractsByEmails({
                    emails: [user.email, user.personal_email],
                });
                return render("user", appPage(session, await resolveProps({
                    title: `${user.full_name} — Users — HammerByte`,
                    user,
                    contracts,
                    projects: getAllCustomerProjects(),
                    projectRates: getUserProjectHourlyRatesByUserId({
                        user_id: user.id,
                    }),
                    allRoles: getAllRoles(),
                    userRoles: getUserRolesByUserId({ user_id: user.id }),
                    profilePicture: getUserProfilePictureByUserId({ user_id: user.id }),
                    smtpAccounts: getAllUserSmtpAccountsByUserId({ user_id: user.id }),
                    canManageOwnData: session?.id === user.id || !!session?.super_admin,
                    USER_LOGIN_METHODS,
                    USER_LOGIN_METHOD_LABELS,
                    USER_LOGIN_EMAILS,
                    USER_LOGIN_EMAIL_LABELS,
                })));
            })
            .get("/app/roles", async ({ render, session }) =>
                render("roles", appPage(session, await resolveProps({
                    title: "Roles — HammerByte",
                    allRoles: getAllRoles(),
                    allAuthorities: getAllAuthorities(),
                }))),
            )
            .get("/app/roles/:id", async ({ render, session, params, redirect }) => {
                const role = await getRoleById({ id: Number(params.id) });
                if (!role) {
                    return redirect("/not-found");
                }
                return render("role", appPage(session, {
                    title: `${role.title} — Roles — HammerByte`,
                    role,
                    roleAuthorities: await getRoleAuthoritiesByRoleId({ role_id: role.id }),
                }));
            })
            .get("/app/authorities", async ({ render, session }) =>
                render("authorities", appPage(session, {
                    title: "Authorities — HammerByte",
                    allAuthorities: await getAllAuthorities(),
                })),
            )
            .get("/app/services/:id", async ({ render, session, params, redirect }) => {
                const service = await getServiceById({ id: Number(params.id) });
                if (!service) {
                    return redirect("/not-found");
                }
                return render("service", appPage(session, {
                    title: `${service.title} — Services — HammerByte`,
                    service,
                }));
            })
            .get("/app/expenses/:id", async ({ render, session, params, redirect }) => {
                const expense = await getExpenseById({ id: Number(params.id) });
                if (!expense) {
                    return redirect("/not-found");
                }
                return render("expense", appPage(session, {
                    title: `${expense.title} — Expenses — HammerByte`,
                    expense,
                }));
            })
            .get("/app/gem-tenders", ({ render, session, redirect }) => {
                if (
                    !canUseGemSection({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }
                return render(
                    "gem-tenders-hub",
                    appPage(session, {
                        title: "GEM Tenders — HammerByte",
                        scannerAccess: gemScannerPageAccess(session),
                    }),
                );
            })
            .get("/app/gem-documents", async ({ render, session, redirect }) => {
                const currentUser = {
                    id: session?.id,
                    super_admin: !!session?.super_admin,
                    authorities: session?.authorities ?? [],
                };
                if (!canUseGemSection(currentUser)) {
                    return redirect("/app");
                }
                return render(
                    "gem-documents",
                    appPage(session, {
                        title: "Documents — GEM Tenders — HammerByte",
                        documents: await getAllGemDocuments(),
                        canManage: canManageGemDocuments(currentUser),
                    }),
                );
            })
            .get("/app/gem-vendor-documents/:vendorId", ({ params, redirect }) =>
                redirect(`/app/gem-vendors/${params.vendorId}?tab=documents`),
            )
            .get("/app/gem-vendors", ({ redirect }) =>
                redirect("/app/gem-categories?tab=vendors"),
            )
            .get("/app/gem-vendors/:id", async ({ render, session, params, query, redirect }) => {
                const currentUser = {
                    id: session?.id,
                    super_admin: !!session?.super_admin,
                    authorities: session?.authorities ?? [],
                };
                if (!canManageGemVendorDocuments(currentUser)) {
                    return redirect("/app");
                }

                const vendor = await getGemVendorById({ id: params.id });
                if (!vendor) {
                    return redirect("/not-found");
                }

                const [enriched] = await attachCategoriesToVendors([vendor]);
                const tabRaw = String(query?.tab || "").toLowerCase();
                const tab =
                    tabRaw === "documents"
                        ? "documents"
                        : tabRaw === "phrases" || tabRaw === "product-phrases"
                          ? "phrases"
                          : "details";

                return render(
                    "gem-vendor",
                    appPage(session, await resolveProps({
                        title: `${enriched.name || "Vendor"} — HammerByte`,
                        vendor: enriched,
                        documents: getGemVendorDocumentsByVendorId({
                            vendor_id: enriched.id,
                        }),
                        productPhrases: getProductPhrasesForVendor({
                            vendor_id: enriched.id,
                        }),
                        activeTab: tab,
                    })),
                );
            })
            .get("/app/gem-assistants", ({ redirect }) => redirect("/app/gem-categories"))
            .get("/app/gem-categories/:id", async ({ render, session, redirect, params }) => {
                if (
                    !canUseGemCategories(session?.authorities, {
                        super_admin: session?.super_admin,
                    })
                ) {
                    return redirect("/app/gem-tenders");
                }
                const scannerAccess = gemScannerPageAccess(session);
                if (!scannerAccess.categories) {
                    return redirect("/app/gem-categories");
                }
                const categoryId = Number(params.id);
                if (!(categoryId >= 1)) {
                    return redirect("/app/gem-categories?tab=categories");
                }
                const category = await getGemTenderCategoryById({ id: categoryId });
                if (!category) {
                    return redirect("/not-found");
                }
                const [withVendors] = await attachVendorsToCategories([category]);
                return render(
                    "gem-tender-category",
                    appPage(session, await resolveProps({
                        title: `${category.name} — Categories — Scanner — HammerByte`,
                        tenderCategory: withVendors || category,
                        categorySearchKeywords: getAllGemTenderCategorySearchKeywordsByCategoryId({
                            tender_category_id: categoryId,
                        }),
                        vendors: getAllGemVendors(),
                        GEM_TENDER_CATEGORY_KIND_LABELS,
                    })),
                );
            })
            .get("/app/gem-categories", async ({ render, session, redirect, query }) => {
                if (
                    !canUseGemCategories(session?.authorities, {
                        super_admin: session?.super_admin,
                    })
                ) {
                    return redirect("/app/gem-tenders");
                }
                // Each tab (and the Scan button) has its own authority; only load what is shown.
                const scannerAccess = gemScannerPageAccess(session);
                let tenderCategories = [];
                if (scannerAccess.categories || scannerAccess.vendors || scannerAccess.canSetAiModel) {
                    tenderCategories = await attachVendorsToCategories(
                        await getAllGemTenderCategories(),
                    );
                }
                let scannerVendors = [];
                if (scannerAccess.vendors) {
                    const vendors = await attachCategoriesToVendors(await getAllGemVendors());
                    const documentCounts = await countGemVendorDocumentsByVendorIds({
                        vendor_ids: vendors.map((vendor) => vendor.id),
                    });
                    scannerVendors = vendors.map((vendor) => ({
                        ...vendor,
                        document_count: documentCounts.get(Number(vendor.id)) || 0,
                    }));
                }
                const requestedTab = String(query?.tab || "").toLowerCase();
                const openId = Number(query?.open);
                const range = resolveGemScanHistoryRange(query);
                const aiModelOptions = scannerAccess.canSetAiModel
                    ? await loadAiPlatformOptions({ module: AI_MODULES.GEM_TENDER_ANALYSIS })
                    : null;
                const aiAnalysisSettings = scannerAccess.canSetAiModel
                    ? toPublicGemAiAnalysisSettings(await getGemAiAnalysisSetting())
                    : null;
                return render(
                    "gem-categories",
                    appPage(session, await resolveProps({
                        title: "Scanner — GEM Tenders — HammerByte",
                        scannerAccess,
                        aiModelOptions,
                        aiAnalysisSettings,
                        runAsUsers: scannerAccess.canSetAiModel || scannerAccess.canStartScan
                            ? getLoginActiveUsers().then((users) =>
                                  users.map((user) => ({
                                      id: user.id,
                                      name: user.full_name || user.email,
                                  })),
                              )
                            : [],
                        currentUserId: session?.id ?? null,
                        tenderCategories,
                        scannerVendors,
                        vendors: [],
                        GEM_TENDER_CATEGORY_KIND_LABELS,
                        initialTab: requestedTab,
                        range,
                        runs: getAllGemTenderScanRuns({
                            ...range,
                            includeIds: openId >= 1 ? [openId] : [],
                        }),
                        canStop: hasGemScannerAccess(
                            {
                                authorities: session?.authorities,
                                super_admin: session?.super_admin,
                            },
                            GEM_SCANNER_FEATURES.START_SCAN,
                        ),
                        openRunId: openId >= 1 ? openId : null,
                        GEM_TENDER_SCAN_TYPE_LABELS,
                        GEM_TENDER_SCAN_STATUS_LABELS,
                        GEM_TENDER_SCAN_ITEM_TYPE_LABELS,
                        GEM_TENDER_SCAN_ITEM_OUTCOME_LABELS,
                    })),
                );
            })
            .get("/app/ai-rule-engine", async ({ render, session, redirect, query }) => {
                const currentUser = {
                    id: session?.id,
                    super_admin: !!session?.super_admin,
                    authorities: session?.authorities ?? [],
                };
                if (!canUseAiRuleEngine(currentUser)) {
                    return redirect("/app");
                }

                const gemTab = await ensureGemAiRuleTab();
                const tabs = await getAllAiRuleTabs();
                const requestedTabId = Number(query?.tab);
                const activeTab =
                    tabs.find((tab) => Number(tab.id) === requestedTabId) ||
                    tabs.find((tab) => tab.slug === "gem") ||
                    tabs[0] ||
                    gemTab;
                const rules = activeTab
                    ? await getAiRulesByTabId({ tab_id: activeTab.id })
                    : [];

                return render(
                    "ai-rule-engine",
                    appPage(session, {
                        title: "AI Rule Engine — HammerByte",
                        tabs,
                        activeTab,
                        rules,
                    }),
                );
            })
            .get("/app/ai", ({ session, redirect }) => {
                const authorities = session?.authorities ?? [];
                const isSuperAdmin = !!session?.super_admin;
                if (isSuperAdmin || authorities.includes("USE_PAGE_AI_RULE_ENGINE")) {
                    return redirect("/app/ai-rule-engine");
                }
                if (authorities.includes("USE_PAGE_AI_PLATFORMS")) {
                    return redirect("/app/ai-platforms");
                }
                return redirect("/app");
            })
            .get("/app/ai-platforms", async ({ render, session, redirect }) => {
                const currentUser = {
                    id: session?.id,
                    super_admin: !!session?.super_admin,
                    authorities: session?.authorities ?? [],
                };
                if (!canUseAiPlatforms(currentUser)) {
                    return redirect("/app");
                }
                const platforms = (await getAllAiPlatforms()).map(toPublicAiPlatform);
                return render(
                    "ai-platforms",
                    appPage(session, {
                        title: "AI Platforms — HammerByte",
                        platforms,
                    }),
                );
            })
            .get("/app/gem-tender-scan-history", ({ redirect, query }) => {
                const params = new URLSearchParams();
                params.set("tab", "history");
                const openId = Number(query?.open);
                if (openId >= 1) params.set("open", String(openId));
                if (query?.from) params.set("from", String(query.from));
                if (query?.to) params.set("to", String(query.to));
                return redirect(`/app/gem-categories?${params}`);
            })
            // Old per-run page: details now open inline on the Scanner History tab.
            .get("/app/gem-tender-scan-history/:id", ({ redirect, params }) => {
                const runId = Number(params.id);
                return redirect(
                    runId >= 1
                        ? `/app/gem-categories?tab=history&open=${runId}`
                        : "/app/gem-categories?tab=history",
                );
            })
            .get("/app/gem-keyword-tenders", ({ redirect, query }) => {
                const search = new URLSearchParams(query || {}).toString();
                return redirect(`/app/gem-tenders/list${search ? `?${search}` : ""}`);
            })
            .get("/app/gem-keyword-tenders/:id", ({ redirect, params }) =>
                redirect(`/app/gem-tenders/${encodeURIComponent(params.id)}`),
            )
            .get("/app/gem-keyword-tender-report", ({ redirect, query }) => {
                const search = new URLSearchParams(query || {}).toString();
                return redirect(`/app/gem-tender-report${search ? `?${search}` : ""}`);
            })
            .get("/app/gem-tenders/list", async ({ render, session, query, redirect }) => {
                if (
                    !canUseGemTenders({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }

                const defaults = defaultDateRangeDays({ daysAhead: 7 });
                const from =
                    parseQueryDate(query.from) || defaults.from;
                const to =
                    parseQueryDate(query.to) || defaults.to;

                const rangeFrom = from <= to ? from : to;
                const rangeTo = from <= to ? to : from;

                const tenders = await getAllGemTenders({
                    from: rangeFrom,
                    to: rangeTo,
                });
                const vendorLinks = await getGemTenderVendorsByTenderIds({
                    tender_ids: tenders.map((row) => Number(row.id)).filter((id) => id >= 1),
                });
                const vendorsByTender = new Map();
                for (const link of vendorLinks) {
                    const tenderId = Number(link.gem_tender_id);
                    if (!vendorsByTender.has(tenderId)) {
                        vendorsByTender.set(tenderId, []);
                    }
                    vendorsByTender.get(tenderId).push(Number(link.vendor_id));
                }
                for (const tender of tenders) {
                    tender.vendor_ids = (
                        vendorsByTender.get(Number(tender.id)) || []
                    ).filter((id) => id >= 1);
                }

                return render("gem-tenders", appPage(session, await resolveProps({
                    title: "Tenders — GEM Tenders — HammerByte",
                    from: rangeFrom,
                    to: rangeTo,
                    userId: session?.id,
                    tenderCategories: getAllGemTenderCategories(),
                    users: getLoginActiveUsers(),
                    vendors: getAllGemVendors(),
                    tenders,
                    GEM_TENDER_STAGE_LABELS,
                    GEM_TENDER_ELIGIBILITY_CHOICE_LABELS,
                    GEM_TENDER_PRIORITY_LABELS,
                })));
            })
            .get("/app/gem-tender-report", async ({ render, session, query, redirect }) => {
                if (
                    !canUseGemTenders({
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    })
                ) {
                    return redirect("/app");
                }

                const defaults = defaultDateRangeLookingBack({ daysBack: 6 });
                const from =
                    parseQueryDate(query.from) || defaults.from;
                const to =
                    parseQueryDate(query.to) || defaults.to;

                const rangeFrom = from <= to ? from : to;
                const rangeTo = from <= to ? to : from;
                const report = await buildGemTenderReport({
                    from: rangeFrom,
                    to: rangeTo,
                });

                return render("gem-tender-report", appPage(session, {
                    title: "Employee activity — GEM Tenders — HammerByte",
                    from: rangeFrom,
                    to: rangeTo,
                    report,
                }));
            })
            .get(
                "/app/gem-tenders/:id",
                async ({ render, session, params, redirect }) => {
                    if (
                        !canUseGemTenders({
                            id: session?.id,
                            super_admin: !!session?.super_admin,
                            authorities: session?.authorities ?? [],
                        })
                    ) {
                        return redirect("/app");
                    }

                    const tender = await getGemTenderById({ id: params.id });
                    if (!tender) {
                        return redirect("/not-found");
                    }

                    const canManageDocuments = canManageTenderDocuments({
                        currentUser: {
                            id: session?.id,
                            super_admin: !!session?.super_admin,
                        },
                        tender,
                    });
                    const currentUser = {
                        id: session?.id,
                        super_admin: !!session?.super_admin,
                        authorities: session?.authorities ?? [],
                    };
                    const canManageVendors = canAssignGemTenderVendors(currentUser);
                    const [tenderVendors, categoryVendors, allVendors, activeUsers, aiAnalysisRuns] =
                        await Promise.all([
                            getGemTenderVendorsByTenderId({ gem_tender_id: tender.id }),
                            (tender.tender_category_ids || []).length
                                ? getGemVendorsByTenderCategoryIds({
                                      tender_category_ids: tender.tender_category_ids,
                                  })
                                : [],
                            getAllGemVendors().then(attachCategoriesToVendors),
                            getLoginActiveUsers(),
                            getAllGemTenderAiAnalysisRunsByTenderId({ tender_id: tender.id }),
                        ]);

                    let assigneeUsers = activeUsers;
                    const assigneeId = Number(tender.assignee_user_id);
                    if (
                        assigneeId >= 1 &&
                        !assigneeUsers.some((user) => Number(user.id) === assigneeId)
                    ) {
                        const currentAssignee = await getUserById({ id: assigneeId });
                        if (currentAssignee) {
                            assigneeUsers = [...assigneeUsers, currentAssignee];
                        }
                    }

                    return render("gem-tender", appPage(session, await resolveProps({
                        title: `Tender ${tender.tender_id} — HammerByte`,
                        tender,
                        userId: session?.id,
                        users: assigneeUsers,
                        tenderCategories: getAllGemTenderCategories(),
                        activities: getAllGemTenderActivitiesByTenderId({
                            gem_tender_id: tender.id,
                        }),
                        comments: getAllGemTenderCommentsByTenderId({
                            gem_tender_id: tender.id,
                        }),
                        documents: getAllGemTenderDocumentsByTenderId({
                            gem_tender_id: tender.id,
                        }),
                        canManageDocuments,
                        canManageVendors,
                        tenderVendors,
                        categoryVendors,
                        allVendors,
                        relockMessage: relockStateOf(tender)?.lock_message || "",
                        GEM_TENDER_STAGE_LABELS,
                        GEM_TENDER_PIPELINE_STAGES,
                        GEM_TENDER_ELIGIBILITY_CHOICE_LABELS,
                        GEM_TENDER_PRIORITY_LABELS,
                        GEM_TENDER_FILING_MIN_DOCUMENTS,
                        GEM_TENDER_LOCK_MESSAGES,
                        tenderEmails: getAllGemTenderEmailsByTenderId({
                            gem_tender_id: tender.id,
                        }),
                        smtpAccounts: getSmtpAccountsForTenderEmail({ user_id: session?.id }),
                        GEM_TENDER_EMAIL_DEFAULT_CC,
                        buyerPhoneInfo: describePhone(tender.buyer_phone),
                        tenderContacts: loadGemTenderContacts({ gem_tender_id: tender.id }),
                        aiCriteria: checkGemTenderAiCriteria(tender),
                        aiAnalysisRuns,
                        aiAnalysisDone: isGemTenderAiAnalysisDone(aiAnalysisRuns),
                        scanFinds: getAllGemTenderScanFindsByTenderId({ gem_tender_id: tender.id }),
                    })));
                },
            ),
    );
