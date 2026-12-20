import { INQUIRY_SOURCES } from "../constants.js";
import { addInquiry } from "../services/inquiries.js";
import {
    getPublicConsultationTopics,
    requestConsultationOtp,
    verifyConsultationOtpAndBook,
} from "../services/consultation_bookings.js";
import { getPublicAvailableConsultationSlots } from "../services/consultation_slots.js";

const COMPANY_INFO = {
    name: "HammerByte",
    tagline: "Custom software development company in Nadiad, Gujarat, India",
    description:
        "HammerByte builds custom websites, web applications, mobile apps, and enterprise platforms for businesses and institutions across India. 11+ years of experience, 70+ projects delivered.",
    services: [
        "Custom web application development",
        "Corporate websites and landing pages",
        "Android and iOS mobile app development (Flutter, React Native, Java)",
        "EdTech and institute management platforms",
        "E-commerce and retail platforms",
        "Healthcare and clinic sites",
        "Desktop and IoT software",
        "API development and third-party integrations",
    ],
    products: [
        {
            name: "Your Institute",
            description:
                "Coaching centre and educational institute management system for India. Manages batches, fees, exams, attendance, and roles.",
            url: "https://hammerbyte.co.in/products/your-institute",
        },
    ],
    technologies: ["React", "Flutter", "React Native", "Node.js", "Bun", "PHP", "MySQL", "Java", "Python"],
    location: {
        address: "206, Beverly Arcade, Near Woodland Restaurant, Maha Gujarat Hospital Road",
        city: "Nadiad",
        state: "Gujarat",
        pin: "387001",
        country: "India",
    },
    contact: {
        email: "support@hammerbyte.co.in",
        phone: "+91 97258-37442",
        whatsapp: "+91 97258-37442",
        linkedin: "https://www.linkedin.com/company/hammerbyte/",
        website: "https://hammerbyte.co.in",
    },
    consultation_url: "https://hammerbyte.co.in/consultation",
    inquiry_url: "https://hammerbyte.co.in/#contact",
    careers_url: "https://hammerbyte.co.in/careers",
    response_time: "Within 48 hours",
    typical_timelines: {
        "Corporate website (5 pages)": "2–4 weeks",
        "Custom web application": "2–4 months",
        "Mobile app (Android + iOS)": "3–5 months",
        "Enterprise platform": "6–12 months",
    },
};

export const TOOL_DEFINITIONS = [
    {
        name: "get_company_info",
        description:
            "Get current, structured information about HammerByte — services, products, technologies, contact details, location, and typical timelines. Use this to accurately answer questions about HammerByte instead of relying on training data.",
        inputSchema: { type: "object", properties: {}, required: [] },
    },
    {
        name: "submit_inquiry",
        description:
            "Submit a contact inquiry to HammerByte. Use when someone wants to hire HammerByte, get a quote, or be contacted about their services. Phone is required; all other fields are optional.",
        inputSchema: {
            type: "object",
            properties: {
                phone: {
                    type: "string",
                    description: "Phone number of the person (e.g. +919725837442)",
                },
                full_name: { type: "string", description: "Full name" },
                email: { type: "string", description: "Email address" },
                organization: { type: "string", description: "Company or organization name" },
                city: { type: "string", description: "City" },
            },
            required: ["phone"],
        },
    },
    {
        name: "list_consultation_topics",
        description:
            "List available topics for a free consultation with HammerByte. Call this first so the user can pick a topic before booking.",
        inputSchema: { type: "object", properties: {}, required: [] },
    },
    {
        name: "list_consultation_slots",
        description:
            "List available time slots for a free consultation with HammerByte. Each slot has an id, start time, and the owner's name.",
        inputSchema: { type: "object", properties: {}, required: [] },
    },
    {
        name: "request_consultation_otp",
        description:
            "Start the consultation booking: validates details and sends a 4-digit OTP to the user's email. Returns a verification_token. After calling this, ask the user to check their email and share the OTP so you can call confirm_consultation_booking.",
        inputSchema: {
            type: "object",
            properties: {
                full_name: { type: "string", description: "Full name of the person" },
                phone: { type: "string", description: "Phone number" },
                email: { type: "string", description: "Email address where the OTP will be sent" },
                topic_id: {
                    type: "number",
                    description: "Topic ID from list_consultation_topics",
                },
                slot_id: {
                    type: "number",
                    description: "Slot ID from list_consultation_slots",
                },
            },
            required: ["full_name", "phone", "email", "topic_id", "slot_id"],
        },
    },
    {
        name: "confirm_consultation_booking",
        description:
            "Complete the consultation booking by verifying the OTP the user received by email. Use the verification_token from request_consultation_otp and the 4-digit OTP the user provides.",
        inputSchema: {
            type: "object",
            properties: {
                verification_token: {
                    type: "string",
                    description: "Token returned by request_consultation_otp",
                },
                otp: { type: "string", description: "4-digit OTP from the user's email" },
            },
            required: ["verification_token", "otp"],
        },
    },
];

function companyInfoResult() {
    return {
        content: [{ type: "text", text: JSON.stringify(COMPANY_INFO) }],
    };
}

async function runService(fn, body) {
    const set = { status: 200 };
    const result = await fn({ body, set });
    const isError = set.status >= 400;
    return {
        content: [{ type: "text", text: JSON.stringify(result) }],
        ...(isError ? { isError: true } : {}),
    };
}

export async function callTool(name, args = {}) {
    switch (name) {
        case "get_company_info":
            return companyInfoResult();

        case "submit_inquiry":
            return runService(addInquiry, { ...args, source: INQUIRY_SOURCES.AI });

        case "list_consultation_topics":
            return runService(getPublicConsultationTopics, {});

        case "list_consultation_slots":
            return runService(getPublicAvailableConsultationSlots, {});

        case "request_consultation_otp":
            return runService(requestConsultationOtp, args);

        case "confirm_consultation_booking":
            return runService(verifyConsultationOtpAndBook, args);

        default:
            return null;
    }
}
