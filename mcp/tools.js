import { INQUIRY_SOURCES } from "../constants.js";
import { addInquiry } from "../services/inquiries.js";
import {
    getPublicConsultationTopics,
    requestConsultationOtp,
    verifyConsultationOtpAndBook,
} from "../services/consultation_bookings.js";
import { getPublicAvailableConsultationSlots } from "../services/consultation_slots.js";

export const TOOL_DEFINITIONS = [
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
