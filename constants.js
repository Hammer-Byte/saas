/** Default Bun/Elysia max request body size (bytes). Override with MAX_REQUEST_BODY_SIZE. */
export const DEFAULT_MAX_REQUEST_BODY_SIZE = 1536 * 1024 * 1024;

export const ERRORS = {
    UNAUTHORIZED: "Unauthorized",
    FILE_REQUIRED: "File name is required",
    ACCUMULATOR_REQUIRED: "Accumulator is required",
    RECIPIENT_REQUIRED: "Recipient is required or invalid",
    SUBJECT_REQUIRED: "Subject is required",
    BODY_REQUIRED: "Body is required",
    HTML_ENABLED_REQUIRED: "HTML enabled is required",
    FULL_NAME_REQUIRED: "Full name is required",
    PHONE_REQUIRED: "Phone is required",
    EMAIL_INVALID: "Email is invalid",
    PROFESSIONAL_EMAIL_DOMAIN: "Professional email must be @hammerbyte.co.in",
    PERSONAL_EMAIL_REQUIRED: "Personal email is required",
    LOGIN_EMAIL_INVALID: "Login email choice is invalid",
    PERSONAL_EMAIL_IN_USE: "A user with this personal email already exists",
    NO_SUCH_USER: "No Such User Found",
    INVALID_OTP: "Invalid OTP",
    INVALID_PASSWORD: "Invalid email or password",
    LOGIN_METHOD_NOT_ALLOWED: "This login method is not allowed for this user",
    LOGIN_BLOCKED: "Login is blocked for this account",
    PASSWORD_REQUIRED: "Password is required",
    CONTRACT_ALREADY_BROKEN: "Contract is already broken",
    CONTRACT_NOT_SIGNED: "Contract must be signed before transferring to a user",
    CONTRACT_USER_EXISTS: "A user with this contract email already exists",
};

export const USER_PROFESSIONAL_EMAIL_DOMAIN = "@hammerbyte.co.in";
export const USER_PROFESSIONAL_EMAIL_PATTERN = "^[a-zA-Z0-9._%+-]+@hammerbyte\\.co\\.in$";
export const USER_PHONE_PATTERN = "^\\+?[0-9]{10,13}$";

export const CONTRACT_BROKEN_BY = {
    HAMMERBYTE: "hammerbyte",
    CONTRACTOR: "contractor",
};

export const CONTRACT_BROKEN_BY_LABELS = {
    [CONTRACT_BROKEN_BY.HAMMERBYTE]: "HammerByte",
    [CONTRACT_BROKEN_BY.CONTRACTOR]: "Contractor",
};

export const USER_LOGIN_METHODS = {
    OTP: "otp",
    PASSWORD: "password",
    BOTH: "both",
};

export const USER_LOGIN_METHOD_LABELS = {
    [USER_LOGIN_METHODS.OTP]: "Email OTP",
    [USER_LOGIN_METHODS.PASSWORD]: "Email password",
    [USER_LOGIN_METHODS.BOTH]: "OTP or password",
};

/** Which stored email address is used at the login screen. */
export const USER_LOGIN_EMAILS = {
    PROFESSIONAL: "professional",
    PERSONAL: "personal",
};

export const USER_LOGIN_EMAIL_LABELS = {
    [USER_LOGIN_EMAILS.PROFESSIONAL]: "Professional email",
    [USER_LOGIN_EMAILS.PERSONAL]: "Personal email",
};

export const SWAGGER = {
    APPLICATION: "Saas Mailer",
};

export const AUTHORITIES = {
    USE_PAGE_PROJECTS: "USE_PAGE_PROJECTS",
    USE_PAGE_EXPENSES: "USE_PAGE_EXPENSES",
    USE_PAGE_REVENUE: "USE_PAGE_REVENUE",
    USE_PAGE_CUSTOMERS: "USE_PAGE_CUSTOMERS",
    USE_PAGE_INVOICES: "USE_PAGE_INVOICES",
    MANAGE_INVOICES: "MANAGE_INVOICES",
    USE_PAGE_INQUIRIES: "USE_PAGE_INQUIRIES",
    USE_PAGE_CRM: "USE_PAGE_CRM",
    USE_PAGE_SUPPLIERS: "USE_PAGE_SUPPLIERS",
    USE_PAGE_CONTRACTS: "USE_PAGE_CONTRACTS",
    USE_PAGE_JOBS: "USE_PAGE_JOBS",
    USE_PAGE_SERVERS: "USE_PAGE_SERVERS",
    ADD_SERVER: "ADD_SERVER",
    MANAGE_SERVERS: "MANAGE_SERVERS",
    MANAGE_SERVER_MAPPING: "MANAGE_SERVER_MAPPING",
    USE_PAGE_TASKS: "USE_PAGE_TASKS",
    USE_PAGE_GEM_TENDERS: "USE_PAGE_GEM_TENDERS",
    USE_PAGE_GEM_CATEGORIES: "USE_PAGE_GEM_CATEGORIES",
    START_GEM_SCAN: "START_GEM_SCAN",
    USE_GEM_SCANNER_DIRECT_SEARCH: "USE_GEM_SCANNER_DIRECT_SEARCH",
    USE_GEM_SCANNER_ADVANCE_SEARCH: "USE_GEM_SCANNER_ADVANCE_SEARCH",
    USE_GEM_SCANNER_CATEGORIES: "USE_GEM_SCANNER_CATEGORIES",
    USE_GEM_SCANNER_IN_SCOPE_PHRASES: "USE_GEM_SCANNER_IN_SCOPE_PHRASES",
    USE_GEM_SCANNER_SCOPE: "USE_GEM_SCANNER_SCOPE",
    USE_GEM_SCANNER_ELIGIBILITY_RULES: "USE_GEM_SCANNER_ELIGIBILITY_RULES",
    USE_GEM_SCANNER_VENDORS: "USE_GEM_SCANNER_VENDORS",
    USE_PAGE_AI_RULE_ENGINE: "USE_PAGE_AI_RULE_ENGINE",
    USE_PAGE_AI_PLATFORMS: "USE_PAGE_AI_PLATFORMS",
    USE_GEM_SCANNER_AI_MODEL: "USE_GEM_SCANNER_AI_MODEL",
    ASSIGN_GEM_TENDER_ASSIGNEE: "ASSIGN_GEM_TENDER_ASSIGNEE",
    ASSIGN_GEM_TENDER_VENDOR: "ASSIGN_GEM_TENDER_VENDOR",
    MARK_GEM_TENDER_MASS_STAGE_CHANGE: "MARK_GEM_TENDER_MASS_STAGE_CHANGE",
    ASSIGN_INQUIRY_ASSIGNEE: "ASSIGN_INQUIRY_ASSIGNEE",
    USE_PAGE_APPLICATIONS: "USE_PAGE_APPLICATIONS",
    USE_PAGE_SERVICES: "USE_PAGE_SERVICES",
    USE_PAGE_USERS: "USE_PAGE_USERS",
    USE_PAGE_ROLES: "USE_PAGE_ROLES",
    USE_PAGE_AUTHORITIES: "USE_PAGE_AUTHORITIES",
    MANAGE_ROLES: "MANAGE_ROLES",
    MANAGE_AUTHORITIES: "MANAGE_AUTHORITIES",
    MANAGE_ROLE_AUTHORITIES: "MANAGE_ROLE_AUTHORITIES",
    MANAGE_USER_ROLES: "MANAGE_USER_ROLES",
    MANAGE_INTERNAL_DOCUMENTS: "MANAGE_INTERNAL_DOCUMENTS",
    MANAGE_GEM_DOCUMENTS: "MANAGE_GEM_DOCUMENTS",
    MANAGE_GEM_VENDORS: "MANAGE_GEM_VENDORS",
};

export const TASK_STATES = {
    BACKLOG: "backlog",
    ANALYZING: "analyzing",
    IN_PROGRESS: "in_progress",
    UNDER_REVIEW: "under_review",
    DONE: "done",
};

export const TASK_STATE_LABELS = {
    [TASK_STATES.BACKLOG]: "Backlog",
    [TASK_STATES.ANALYZING]: "Analyzing",
    [TASK_STATES.IN_PROGRESS]: "In progress",
    [TASK_STATES.UNDER_REVIEW]: "Under review",
    [TASK_STATES.DONE]: "Done",
};

export const TASK_PRIORITIES = {
    P1: "p1",
    P2: "p2",
    P3: "p3",
    P4: "p4",
    P5: "p5",
};

export const TASK_PRIORITY_LABELS = {
    [TASK_PRIORITIES.P1]: "P1",
    [TASK_PRIORITIES.P2]: "P2",
    [TASK_PRIORITIES.P3]: "P3",
    [TASK_PRIORITIES.P4]: "P4",
    [TASK_PRIORITIES.P5]: "P5",
};

export const GEM_TENDER_PRIORITIES = {
    P1: "p1",
    P2: "p2",
    P3: "p3",
    P4: "p4",
    P5: "p5",
};

export const GEM_TENDER_PRIORITY_LABELS = {
    [GEM_TENDER_PRIORITIES.P1]: "P1",
    [GEM_TENDER_PRIORITIES.P2]: "P2",
    [GEM_TENDER_PRIORITIES.P3]: "P3",
    [GEM_TENDER_PRIORITIES.P4]: "P4",
    [GEM_TENDER_PRIORITIES.P5]: "P5",
};

export const GEM_TENDER_DEFAULT_PRIORITY = GEM_TENDER_PRIORITIES.P5;

/** Stage is NULL until the tender is marked eligible; only these values are allowed after. */
export const GEM_TENDER_STAGES = {
    READY_TO_START: "ready_to_start",
    VENDORS_ASSIGNED: "vendors_assigned",
    WAITING_FOR_OEM_DOCS: "waiting_for_oem_docs",
    WAITING_FOR_HAMMERBYTE_DOCS: "waiting_for_hammerbyte_docs",
    WAITING_FOR_GEM: "waiting_for_gem",
    QUOTE_REQUESTED: "quote_requested",
    QUOTE_READY: "quote_ready",
    PREPARING_DOCS: "preparing_docs",
    DOCUMENTS_READY: "documents_ready",
    FILED: "filed",
};

export const GEM_TENDER_STAGE_LABELS = {
    [GEM_TENDER_STAGES.READY_TO_START]: "Ready To Start",
    [GEM_TENDER_STAGES.VENDORS_ASSIGNED]: "Vendors Assigned",
    [GEM_TENDER_STAGES.WAITING_FOR_OEM_DOCS]: "Waiting For OEM Docs",
    [GEM_TENDER_STAGES.WAITING_FOR_HAMMERBYTE_DOCS]: "Waiting for HammerByte Docs",
    [GEM_TENDER_STAGES.WAITING_FOR_GEM]: "Waiting for GEM",
    [GEM_TENDER_STAGES.QUOTE_REQUESTED]: "Quote Requested",
    [GEM_TENDER_STAGES.QUOTE_READY]: "Quote Ready",
    [GEM_TENDER_STAGES.PREPARING_DOCS]: "Preparing Docs",
    [GEM_TENDER_STAGES.DOCUMENTS_READY]: "Documents Ready",
    [GEM_TENDER_STAGES.FILED]: "Filed",
};

export const GEM_TENDER_PIPELINE_STAGES = [
    GEM_TENDER_STAGES.READY_TO_START,
    GEM_TENDER_STAGES.VENDORS_ASSIGNED,
    GEM_TENDER_STAGES.WAITING_FOR_OEM_DOCS,
    GEM_TENDER_STAGES.WAITING_FOR_HAMMERBYTE_DOCS,
    GEM_TENDER_STAGES.WAITING_FOR_GEM,
    GEM_TENDER_STAGES.QUOTE_REQUESTED,
    GEM_TENDER_STAGES.QUOTE_READY,
    GEM_TENDER_STAGES.PREPARING_DOCS,
    GEM_TENDER_STAGES.DOCUMENTS_READY,
    GEM_TENDER_STAGES.FILED,
];

export const GEM_TENDER_FILING_MIN_DOCUMENTS = 2;

export const GEM_TENDER_LOCK_MESSAGES = {
    DUE_DATE_PASSED: "Tender Disabled As Due Date Passed",
    DEADLINE_MISSED: "Tender's Deadline is Missed",
    OUT_OF_SCOPE: "Out of scope",
    NOT_ELIGIBLE: "Not eligible",
    ALREADY_FILED: "Tender Already Filed",
};

/** Prefilled CC when composing an email from a GEM tender. */
export const GEM_TENDER_EMAIL_DEFAULT_CC = "support@hammerbyte.co.in";

export const GEM_TENDER_SCAN_TYPES = {
    DATE_RANGE: "date_range",
    ADHOC: "adhoc",
    AI_ANALYSIS: "ai_analysis",
};

export const GEM_TENDER_SCAN_TYPE_LABELS = {
    [GEM_TENDER_SCAN_TYPES.DATE_RANGE]: "GEM Scanner",
    [GEM_TENDER_SCAN_TYPES.ADHOC]: "Add tender",
    [GEM_TENDER_SCAN_TYPES.AI_ANALYSIS]: "AI analysis",
};

export const GEM_TENDER_SCAN_STATUSES = {
    QUEUED: "queued",
    RUNNING: "running",
    COMPLETED: "completed",
    COMPLETED_WITH_ERRORS: "completed_with_errors",
    FAILED: "failed",
    STOPPING: "stopping",
    STOPPED: "stopped",
};

export const GEM_TENDER_SCAN_STATUS_LABELS = {
    [GEM_TENDER_SCAN_STATUSES.QUEUED]: "Queued",
    [GEM_TENDER_SCAN_STATUSES.RUNNING]: "Running",
    [GEM_TENDER_SCAN_STATUSES.COMPLETED]: "Completed",
    [GEM_TENDER_SCAN_STATUSES.COMPLETED_WITH_ERRORS]: "Completed with errors",
    [GEM_TENDER_SCAN_STATUSES.FAILED]: "Failed",
    [GEM_TENDER_SCAN_STATUSES.STOPPING]: "Stopping",
    [GEM_TENDER_SCAN_STATUSES.STOPPED]: "Stopped",
};

export const GEM_TENDER_SCAN_ITEM_TYPE_LABELS = {
    date_range: "Date range",
    keyword: "Keyword",
    category: "Category",
    tender_number: "Tender number",
    adhoc: "Add tender",
};

export const GEM_TENDER_SCAN_ITEM_OUTCOME_LABELS = {
    pending: "Pending",
    running: "Running",
    inserted: "New tenders added",
    partial: "Partly added",
    no_results: "No results on GeM",
    no_category_match: "No matching GeM category",
    skipped_only: "Nothing new (all skipped)",
    failed: "Failed",
    stopped: "Stopped",
};

/** HammerByte GEM tender category kind (product vs service). */
export const GEM_TENDER_CATEGORY_KINDS = {
    PRODUCT: "product",
    SERVICE: "service",
};

export const GEM_TENDER_CATEGORY_KIND_LABELS = {
    [GEM_TENDER_CATEGORY_KINDS.PRODUCT]: "Product",
    [GEM_TENDER_CATEGORY_KINDS.SERVICE]: "Service",
};

export const GEM_TENDER_MAX_ASSIGNED_CATEGORIES = 10;

function gemTenderFlagOn(value) {
    return value === true || value === 1 || value === "1";
}

/** Copy a category Kind onto a tender. Uncategorized stays both off. */
export function gemTenderTypeFlagsFromCategoryKind(kind) {
    if (kind == null || String(kind).trim() === "") {
        return { is_product: false, is_service: false };
    }
    if (String(kind).trim().toLowerCase() === GEM_TENDER_CATEGORY_KINDS.SERVICE) {
        return { is_product: false, is_service: true };
    }
    return { is_product: true, is_service: false };
}

/** Union of category Kinds. Mixed Product and Service checks both flags. */
export function gemTenderTypeFlagsFromCategoryKinds(kinds = []) {
    let is_product = false;
    let is_service = false;
    for (const kind of kinds || []) {
        const flags = gemTenderTypeFlagsFromCategoryKind(kind);
        if (flags.is_product) is_product = true;
        if (flags.is_service) is_service = true;
    }
    return { is_product, is_service };
}

export function gemTenderTypeIsUnset(tender = {}) {
    return !gemTenderFlagOn(tender.is_product) && !gemTenderFlagOn(tender.is_service);
}

export function gemTenderTypeLabel(tender = {}) {
    const parts = [];
    if (gemTenderFlagOn(tender.is_product)) parts.push("Product");
    if (gemTenderFlagOn(tender.is_service)) parts.push("Service");
    return parts.join(" · ");
}

/** Radio choice on a tender; each value is also the name of its boolean column. */
export const GEM_TENDER_ELIGIBILITY_CHOICES = {
    ELIGIBLE: "eligible",
    PROBABLY_ELIGIBLE: "probably_eligible",
    IN_SCOPE: "in_scope",
    INELIGIBLE: "ineligible",
    OUT_OF_SCOPE: "out_of_scope",
    REQUIRES_REVIEW: "requires_review",
};

export const GEM_TENDER_ELIGIBILITY_CHOICE_LABELS = {
    [GEM_TENDER_ELIGIBILITY_CHOICES.ELIGIBLE]: "Eligible",
    [GEM_TENDER_ELIGIBILITY_CHOICES.PROBABLY_ELIGIBLE]: "Probably eligible",
    [GEM_TENDER_ELIGIBILITY_CHOICES.IN_SCOPE]: "In scope",
    [GEM_TENDER_ELIGIBILITY_CHOICES.INELIGIBLE]: "Not eligible",
    [GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE]: "Out of scope",
    [GEM_TENDER_ELIGIBILITY_CHOICES.REQUIRES_REVIEW]: "Requires review",
};

export const INQUIRY_STATES = {
    NEW: "new",
    ASSIGNED: "assigned",
    IN_PROGRESS: "in_progress",
    POTENTIAL: "potential",
    IGNORED: "ignored",
    CLOSED: "closed",
    CANCELED: "canceled",
};

export const INQUIRY_STATE_LABELS = {
    [INQUIRY_STATES.NEW]: "New",
    [INQUIRY_STATES.ASSIGNED]: "Assigned",
    [INQUIRY_STATES.IN_PROGRESS]: "In progress",
    [INQUIRY_STATES.POTENTIAL]: "Potential",
    [INQUIRY_STATES.IGNORED]: "Ignored",
    [INQUIRY_STATES.CLOSED]: "Closed",
    [INQUIRY_STATES.CANCELED]: "Canceled",
};

export const INQUIRY_SOURCES = {
    WEBSITE: "website",
    MANUAL: "manual",
    YOUR_INSTITUTE: "your-institute",
    AI: "ai",
};

export const INQUIRY_SOURCE_LABELS = {
    [INQUIRY_SOURCES.WEBSITE]: "Website",
    [INQUIRY_SOURCES.MANUAL]: "Manual",
    [INQUIRY_SOURCES.YOUR_INSTITUTE]: "Your Institute",
    [INQUIRY_SOURCES.AI]: "AI Assistant",
};

/** Day offsets after potential_entered_on for follow-up slots 1–3. */
export const INQUIRY_FOLLOWUP_DAY_OFFSETS = {
    1: 3,
    2: 7,
    3: 15,
};

export const LEAD_EMAIL_KINDS = {
    PERSONAL: "personal",
    PROFESSIONAL: "professional",
};

export const LEAD_EMAIL_KIND_LABELS = {
    [LEAD_EMAIL_KINDS.PERSONAL]: "Personal",
    [LEAD_EMAIL_KINDS.PROFESSIONAL]: "Professional",
};

export const LEAD_COMMUNICATION_CHANNELS = {
    SMS: "sms",
    EMAIL: "email",
};

export const LEAD_COMMUNICATION_CHANNEL_LABELS = {
    [LEAD_COMMUNICATION_CHANNELS.SMS]: "SMS",
    [LEAD_COMMUNICATION_CHANNELS.EMAIL]: "Emails",
};

export const CONSULTATION_DURATION_MINUTES = 30;

export const CONSULTATION_STATUSES = {
    OPEN: "open",
    COMPLETED: "completed",
    NOT_ATTENDED: "not_attended",
    CANCELLED: "cancelled",
};

export const CONSULTATION_STATUS_LABELS = {
    [CONSULTATION_STATUSES.OPEN]: "Open",
    [CONSULTATION_STATUSES.COMPLETED]: "Completed",
    [CONSULTATION_STATUSES.NOT_ATTENDED]: "Not attended",
    [CONSULTATION_STATUSES.CANCELLED]: "Cancelled",
};

export const AUTHORITY_DESCRIPTIONS = {
    USE_PAGE_PROJECTS: "View Projects page",
    USE_PAGE_EXPENSES: "View Expenses page",
    USE_PAGE_REVENUE: "View Revenue page",
    USE_PAGE_CUSTOMERS: "View Customers page",
    USE_PAGE_INVOICES: "View Invoices page",
    MANAGE_INVOICES:
        "Create, update, and delete invoices, items, payments, and send reminders",
    USE_PAGE_INQUIRIES: "View Inquiries page",
    USE_PAGE_CRM: "View CRM (leads and free consultations)",
    USE_PAGE_SUPPLIERS: "View Suppliers page (list and categorization)",
    USE_PAGE_CONTRACTS: "View Contracts page",
    USE_PAGE_JOBS: "View and manage Jobs openings and applications",
    USE_PAGE_SERVERS: "View Servers page",
    ADD_SERVER: "Add monitored servers",
    MANAGE_SERVERS: "Edit and delete monitored servers",
    MANAGE_SERVER_MAPPING: "Change server project assignment and mapped tag",
    USE_PAGE_TASKS: "View Tasks page",
    USE_PAGE_GEM_TENDERS: "View GEM Tenders page",
    USE_PAGE_GEM_CATEGORIES: "Open the GEM Scanner page (Scanner tile) and view scan history",
    START_GEM_SCAN: "Start GEM scans from the Scanner (Scan button)",
    USE_GEM_SCANNER_DIRECT_SEARCH: "Scanner: use the Direct Search tab (view and manage keywords)",
    USE_GEM_SCANNER_ADVANCE_SEARCH: "Scanner: use the Advance Search tab (view and manage groups and GEM categories)",
    USE_GEM_SCANNER_CATEGORIES: "Scanner: use the Categories tab (view and manage HammerByte categories)",
    USE_GEM_SCANNER_IN_SCOPE_PHRASES: "Scanner: use the In scope phrases tab (view and manage phrases)",
    USE_GEM_SCANNER_SCOPE: "Scanner: use the Scope tab (view and edit the public scope text)",
    USE_GEM_SCANNER_ELIGIBILITY_RULES: "Scanner: use the Eligibility rules tab (view and edit the public rules text)",
    USE_GEM_SCANNER_VENDORS: "Scanner: use the Vendors tab (view and manage the vendor catalog)",
    USE_PAGE_AI_RULE_ENGINE:
        "Open AI Rule Engine on the dashboard (manage tabs and public AI rules)",
    USE_PAGE_AI_PLATFORMS:
        "Open AI Platforms on the dashboard (manage platform keys, endpoints and models)",
    USE_GEM_SCANNER_AI_MODEL:
        "Scanner: configure and run AI tender analysis scans (platform, model, tenders, dates, categories)",
    ASSIGN_GEM_TENDER_ASSIGNEE: "Assign any user as GEM tender assignee",
    ASSIGN_GEM_TENDER_VENDOR: "Assign vendors on eligible GEM tenders",
    MARK_GEM_TENDER_MASS_STAGE_CHANGE: "Bulk change GEM tender stage (comment required)",
    ASSIGN_INQUIRY_ASSIGNEE: "Assign any user as inquiry assignee",
    USE_PAGE_APPLICATIONS: "View Applications page",
    USE_PAGE_SERVICES: "View Services page",
    USE_PAGE_USERS: "View Users page",
    USE_PAGE_ROLES: "View Roles page",
    USE_PAGE_AUTHORITIES: "View Authorities page",
    MANAGE_ROLES: "Create, update, and delete roles",
    MANAGE_AUTHORITIES: "Create and delete authorities",
    MANAGE_ROLE_AUTHORITIES: "Assign authorities to roles",
    MANAGE_USER_ROLES: "Assign roles to users",
    MANAGE_INTERNAL_DOCUMENTS: "Add, edit, and delete internal documents",
    MANAGE_GEM_DOCUMENTS: "Add, edit, and delete GEM section documents",
    MANAGE_GEM_VENDORS: "Manage GEM vendors catalog (legacy; prefer Scanner Vendors tab authority)",
};

/** Staff-inbound notification event keys (user prefs). */
export const NOTIFICATION_EVENT_KEYS = {
    GEM_ASSIGNMENT: "gem.assignment",
    GEM_QUOTE_REQUESTED: "gem.quote_requested",
    GEM_ELIGIBILITY_REMINDER: "gem.eligibility_reminder",
    GEM_SCAN_FINISHED: "gem.scan_finished",
    TASK_ASSIGNED: "task.assigned",
    TASK_REVIEW_REQUESTED: "task.review_requested",
    TASK_OVERDUE: "task.overdue",
    TASK_REMINDER: "task.reminder",
    INQUIRY_NEW_ADMIN: "inquiry.new_admin",
    INQUIRY_ASSIGNED: "inquiry.assigned",
    INQUIRY_MISSING_FOLLOWUP: "inquiry.missing_followup",
    JOB_INTERVIEW_INTERVIEWER: "job.interview_interviewer",
    JOB_INTERVIEW_REMINDER_INTERVIEWER: "job.interview_reminder_interviewer",
    CONSULTATION_OWNER_BOOKED: "consultation.owner_booked",
    CONSULTATION_OWNER_REMINDER: "consultation.owner_reminder",
};

export const NOTIFICATION_CATEGORIES = [
    { id: "gem", label: "GEM" },
    { id: "tasks", label: "Tasks" },
    { id: "inquiries", label: "Inquiries" },
    { id: "jobs", label: "Jobs" },
    { id: "consultations", label: "Consultations" },
];

/**
 * Catalog of configurable staff notifications.
 * defaultChannels: channels used when no USER_NOTIFICATION_PREFERENCES row exists.
 */
export const NOTIFICATION_EVENTS = [
    {
        key: NOTIFICATION_EVENT_KEYS.GEM_ASSIGNMENT,
        category: "gem",
        label: "Assignment",
        defaultChannels: ["professional"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.GEM_QUOTE_REQUESTED,
        category: "gem",
        label: "Quote requested",
        defaultChannels: ["professional"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.GEM_ELIGIBILITY_REMINDER,
        category: "gem",
        label: "Eligibility reminder",
        defaultChannels: ["personal"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.GEM_SCAN_FINISHED,
        category: "gem",
        label: "Scan finished",
        defaultChannels: ["professional"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.TASK_ASSIGNED,
        category: "tasks",
        label: "Assigned",
        defaultChannels: ["professional"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.TASK_REVIEW_REQUESTED,
        category: "tasks",
        label: "Review requested",
        defaultChannels: ["professional"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.TASK_OVERDUE,
        category: "tasks",
        label: "Overdue alert",
        defaultChannels: ["personal"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.TASK_REMINDER,
        category: "tasks",
        label: "Scheduled reminder",
        defaultChannels: ["personal"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.INQUIRY_NEW_ADMIN,
        category: "inquiries",
        label: "New inquiry (admin)",
        defaultChannels: ["professional"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.INQUIRY_ASSIGNED,
        category: "inquiries",
        label: "Assigned",
        defaultChannels: ["professional"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.INQUIRY_MISSING_FOLLOWUP,
        category: "inquiries",
        label: "Missing follow-up",
        defaultChannels: ["professional"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.JOB_INTERVIEW_INTERVIEWER,
        category: "jobs",
        label: "Interview invite (interviewer)",
        defaultChannels: ["professional"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.JOB_INTERVIEW_REMINDER_INTERVIEWER,
        category: "jobs",
        label: "Interview reminder (interviewer)",
        defaultChannels: ["personal"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.CONSULTATION_OWNER_BOOKED,
        category: "consultations",
        label: "Booked (owner)",
        defaultChannels: ["professional"],
    },
    {
        key: NOTIFICATION_EVENT_KEYS.CONSULTATION_OWNER_REMINDER,
        category: "consultations",
        label: "Reminder (owner)",
        defaultChannels: ["professional"],
    },
];

export const NOTIFICATION_EVENT_BY_KEY = Object.fromEntries(
    NOTIFICATION_EVENTS.map((event) => [event.key, event]),
);

export const NOTIFICATION_EVENT_KEY_SET = new Set(
    NOTIFICATION_EVENTS.map((event) => event.key),
);
