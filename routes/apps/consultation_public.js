import { t } from "elysia";
import {
    getPublicConsultationTopics,
    requestConsultationOtp,
    verifyConsultationOtpAndBook,
} from "../../services/consultation_bookings.js";
import { getPublicAvailableConsultationSlots } from "../../services/consultation_slots.js";
import { getPublicConsultationSettings } from "../../services/consultation_settings.js";

export function publicConsultation(app) {
    return app
        .get("/topics", getPublicConsultationTopics, {
            detail: {
                tags: ["Consultation Public"],
                summary: "List active consultation topics",
                description:
                    "Returns all active topics available for free consultations with HammerByte. Use this before booking to let the user choose a topic. Topics cover areas such as project scoping, product demos, and technology advice.",
            },
        })
        .get("/slots", getPublicAvailableConsultationSlots, {
            detail: {
                tags: ["Consultation Public"],
                summary: "List available consultation time slots",
                description:
                    "Returns future time slots that are open for booking a free 30-minute consultation with HammerByte. Each slot includes an id, start time, and the consultant's name. Use slot_id when calling the OTP endpoint.",
            },
        })
        .get("/settings", getPublicConsultationSettings, {
            detail: {
                tags: ["Consultation Public"],
                summary: "Public consultation settings (WhatsApp number, booking config)",
            },
        })
        .post("/otp", requestConsultationOtp, {
            body: t.Object({
                full_name: t.String({ minLength: 1, maxLength: 128 }),
                phone: t.String({ minLength: 8, maxLength: 32 }),
                email: t.String({ minLength: 3, maxLength: 255 }),
                topic_id: t.Numeric({ minimum: 1 }),
                slot_id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["Consultation Public"],
                summary: "Request a verification OTP to book a consultation",
                description:
                    "Validates the booking details and sends a 4-digit OTP to the user's email address. Returns a verification_token that must be passed alongside the OTP to the /book endpoint to confirm the booking. The OTP expires after 10 minutes.",
            },
        })
        .post("/book", verifyConsultationOtpAndBook, {
            body: t.Object({
                verification_token: t.String({ minLength: 1, maxLength: 64 }),
                otp: t.String({ minLength: 4, maxLength: 4 }),
            }),
            detail: {
                tags: ["Consultation Public"],
                summary: "Verify OTP and confirm the consultation booking",
                description:
                    "Verifies the OTP the user received by email and creates the consultation booking. Returns the confirmed booking details including the meeting link, topic, and start time. The slot is marked as taken and a confirmation email is sent to the user.",
            },
        });
}
