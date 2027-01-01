import { Elysia, t } from "elysia";
import { CONSTANTS } from "@hammerbyte/utils";
import parseApplication from "../middlewares/parse_application.js";
import mailer from "./apps/mailer.js";
import bucketizer from "./apps/bucketizer.js";
import inquiries from "./apps/inquiries.js";
import jobApplications, {
    publicJobApplications,
} from "./apps/job_applications.js";
import jobApplicantInterviews from "./apps/job_applicant_interviews.js";
import jobs from "./apps/jobs.js";
import inquiryAdmin from "./apps/inquiry_admin.js";
import inquiryNotes from "./apps/inquiry_notes.js";
import inquiryFollowups from "./apps/inquiry_followups.js";
import leads from "./apps/leads.js";
import leadNotes from "./apps/lead_notes.js";
import leadCommunications from "./apps/lead_communications.js";
import crmConfigs from "./apps/crm_configs.js";
import suppliers from "./apps/suppliers.js";
import supplierCategories from "./apps/supplier_categories.js";
import supplierSubcategories from "./apps/supplier_subcategories.js";
import consultationTopics from "./apps/consultation_topics.js";
import consultationSlots from "./apps/consultation_slots.js";
import consultationBookings from "./apps/consultation_bookings.js";
import consultationSettings from "./apps/consultation_settings.js";
import { publicConsultation } from "./apps/consultation_public.js";
import { mcpPublic } from "./apps/mcp_public.js";
import authentication from "./apps/authentication.js";
import userAuthenticationTokens from "./apps/user_authentication_tokens.js";
import customers from "./apps/customers.js";
import customerProjects from "./apps/customer_projects.js";
import projectApplications from "./apps/project_applications.js";
import applicationServices from "./apps/application_services.js";
import expenses from "./apps/expenses.js";
import customerInvoices from "./apps/customer_invoices.js";
import invoiceItems from "./apps/invoice_items.js";
import invoicePayments from "./apps/invoice_payments.js";
import users from "./apps/users.js";
import services from "./apps/services.js";
import media from "./apps/media.js";
import projectDocuments from "./apps/project_documents.js";
import internalDocuments from "./apps/internal_documents.js";
import contracts from "./apps/contracts.js";
import contractsSign from "./apps/contracts_sign.js";
import contractClauses from "./apps/contract_clauses.js";
import clauseSubclauses from "./apps/clause_subclauses.js";
import gemTenderCategories from "./apps/gem_tender_categories.js";
import gemPublicTexts from "./apps/gem_public_texts.js";
import gemAgent from "./apps/gem_agent.js";
import gemScanner from "./apps/gem_scanner.js";
import gemTenderScanRuns from "./apps/gem_tender_scan_runs.js";
import gemTenders from "./apps/gem_tenders.js";
import gemTenderComments from "./apps/gem_tender_comments.js";
import gemTenderContacts from "./apps/gem_tender_contacts.js";
import gemTenderDocuments from "./apps/gem_tender_documents.js";
import gemDocuments from "./apps/gem_documents.js";
import gemVendors from "./apps/gem_vendors.js";
import gemVendorDocuments from "./apps/gem_vendor_documents.js";
import aiRuleEngine from "./apps/ai_rule_engine.js";
import aiPlatforms from "./apps/ai_platforms.js";
import gemAiAnalysis from "./apps/gem_ai_analysis.js";
import gemTenderEmails from "./apps/gem_tender_emails.js";
import tasks from "./apps/tasks.js";
import taskComments from "./apps/task_comments.js";
import entityComments from "./apps/entity_comments.js";
import taskAttachments from "./apps/task_attachments.js";
import roles from "./apps/roles.js";
import authorities from "./apps/authorities.js";
import roleAuthorities from "./apps/role_authorities.js";
import userRoles from "./apps/user_roles.js";
import servers from "./apps/servers.js";
import monitoredServers from "./apps/monitored_servers.js";
import requireServersBasicAuth from "../middlewares/require_servers_basic_auth.js";
import canUseMailer from "../middlewares/can_use_mailer.js";
import canUseBucketizer from "../middlewares/can_use_bucketizer.js";
import requireApiSession from "../middlewares/require_api_session.js";
import {
    getPublicAiRuleText,
    getPublicRulesText,
    getPublicScopeText,
} from "../services/ai_rule_engine.js";

export const apiRoutes = new Elysia({ prefix: "/api" })
    .get("/status", () => ({
        status: "online",
        runtime: "Bun",
    }))
    .get("/scope", getPublicScopeText, {
        detail: {
            tags: ["Public"],
            summary: "Public free-text scope document (AI rule 1)",
        },
    })
    .get("/rules", getPublicRulesText, {
        detail: {
            tags: ["Public"],
            summary: "Public free-text eligibility rules (AI rule 2)",
        },
    })
    .get("/ai-rules/:id", getPublicAiRuleText, {
        params: t.Object({
            id: t.Numeric({ minimum: 1 }),
        }),
        detail: {
            tags: ["Public"],
            summary: "Public free-text AI rule by id",
        },
    })
    .group("/authentication", authentication)
    .group("/user-authentication-tokens", userAuthenticationTokens)
    .group("/inquiries", inquiries)
    .group("/job-applications", publicJobApplications)
    .group("/consultation", publicConsultation)
    .post("/mcp", mcpPublic, {
        body: t.Any(),
        detail: { tags: ["MCP"], summary: "MCP server endpoint for AI tool use" },
    })
    .group("/contracts", contractsSign)
    .guard({ beforeHandle: [requireServersBasicAuth] }, (app) =>
        app.group("/servers", servers),
    )
    .guard({ beforeHandle: [requireApiSession] }, (app) =>
        app
            .group("/monitored-servers", monitoredServers)
            .group("/project-applications", projectApplications)
            .group("/application-services", applicationServices)
            .group("/expenses", expenses)
            .group("/customers", customers)
            .group("/customer-projects", customerProjects)
            .group("/customer-invoices", customerInvoices)
            .group("/invoice-items", invoiceItems)
            .group("/invoice-payments", invoicePayments)
            .group("/users", users)
            .group("/services", services)
            .group("/media", media)
            .group("/project-documents", projectDocuments)
            .group("/internal-documents", internalDocuments)
            .group("/jobs", jobs)
            .group("/job-applications", jobApplications)
            .group("/job-applicant-interviews", jobApplicantInterviews)
            .group("/contracts", contracts)
            .group("/contract-clauses", contractClauses)
            .group("/clause-subclauses", clauseSubclauses)
            .group("/gem-tender-categories", gemTenderCategories)
            .group("/gem-public-texts", gemPublicTexts)
            .group("/gem-agent", gemAgent)
            .group("/gem-scanner", gemScanner)
            .group("/gem-tender-scan-runs", gemTenderScanRuns)
            .group("/gem-tenders", gemTenders)
            .group("/gem-tender-comments", gemTenderComments)
            .group("/gem-tender-contacts", gemTenderContacts)
            .group("/gem-tender-emails", gemTenderEmails)
            .group("/gem-tender-documents", gemTenderDocuments)
            .group("/gem-documents", gemDocuments)
            .group("/gem-vendors", gemVendors)
            .group("/gem-vendor-documents", gemVendorDocuments)
            .group("/ai-rule-engine", aiRuleEngine)
            .group("/ai-platforms", aiPlatforms)
            .group("/gem-ai-analysis", gemAiAnalysis)
            .group("/inquiries", inquiryAdmin)
            .group("/inquiry-notes", inquiryNotes)
            .group("/inquiry-followups", inquiryFollowups)
            .group("/leads", leads)
            .group("/lead-notes", leadNotes)
            .group("/lead-communications", leadCommunications)
            .group("/crm-configs", crmConfigs)
            .group("/suppliers", suppliers)
            .group("/supplier-categories", supplierCategories)
            .group("/supplier-subcategories", supplierSubcategories)
            .group("/consultation-topics", consultationTopics)
            .group("/consultation-slots", consultationSlots)
            .group("/consultation-bookings", consultationBookings)
            .group("/consultation-settings", consultationSettings)
            .group("/tasks", tasks)
            .group("/task-comments", taskComments)
            .group("/entity-comments", entityComments)
            .group("/task-attachments", taskAttachments)
            .group("/roles", roles)
            .group("/authorities", authorities)
            .group("/role-authorities", roleAuthorities)
            .group("/user-roles", userRoles),
    )
    .group("/services", (app) =>
        app
            .derive(parseApplication)
            .guard({ beforeHandle: [canUseBucketizer] }, (protectedApp) =>
                protectedApp.group(`/${CONSTANTS.SAAS.SERVICES.BUCKETIZER}`, bucketizer),
            )
            .guard({ beforeHandle: [canUseMailer] }, (protectedApp) =>
                protectedApp.group(`/${CONSTANTS.SAAS.SERVICES.MAILER}`, mailer),
            ),
    );
