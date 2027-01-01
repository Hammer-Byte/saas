import { filer, logger } from "@hammerbyte/utils";
import bucketizer from "./libs/bucketizer.js";
import { generateDBTables } from "./libs/db.js";
import { startGemAgentWatcher } from "./libs/gem_agent_watch.js";
import transporter from "./libs/transporter.js";
import { allowTraffic } from "./server.js";
import { startGemAutoScanWatcher } from "./libs/gem_auto_scan.js";
import { startGemTenderEligibilityReminderWatcher } from "./libs/gem_tender_eligibility_remind.js";
import { startGemTenderUnattendedWatcher } from "./libs/gem_tender_unattended.js";
import { startInquiryFollowupReminderWatcher } from "./libs/inquiry_followup_remind.js";
import { startConsultationReminderWatcher } from "./libs/consultation_remind.js";
import { startJobInterviewReminderWatcher } from "./libs/job_interview_remind.js";
import { startServerPingAlertWatcher } from "./libs/server_ping_alert_watch.js";
import { startTaskOverdueAlertWatcher } from "./libs/task_overdue_alert.js";

logger.init({
    saveLogs: false,
});

try {
    await transporter.init();
    logger.success("Email Transporter Ready");
    try {
        await bucketizer.init();
    } catch (error) {
        logger.error(`Bucketizer unavailable - ${error.message}`);
    }
    filer.prepareDirectories([Bun.env.DIRECTORY_MEDIA]);
    logger.success("Required Directories Ready");
    await generateDBTables();
    logger.success("Database Ready (Tables Verified)");
    startGemAgentWatcher();
    logger.success("GeM Agent Watcher Ready");
    startGemAutoScanWatcher();
    logger.success("GEM Auto Scan Watcher Ready");
    startGemTenderEligibilityReminderWatcher();
    logger.success("GEM Tender Eligibility Reminder Watcher Ready");
    startGemTenderUnattendedWatcher();
    logger.success("GEM Tender Unattended Watcher Ready");
    startInquiryFollowupReminderWatcher();
    logger.success("Inquiry Follow-up Reminder Watcher Ready");
    startJobInterviewReminderWatcher();
    logger.success("Job Interview Reminder Watcher Ready");
    startConsultationReminderWatcher();
    logger.success("Consultation Reminder Watcher Ready");
    startServerPingAlertWatcher();
    logger.success("Server Ping Alert Watcher Ready");
    startTaskOverdueAlertWatcher();
    logger.success("Task Overdue Alert Watcher Ready");
    allowTraffic();
} catch (error) {
    logger.error(`Application Exited - ${error.message}`);
}

process.on("uncaughtException", (error) => logger.error(error));
process.on("unhandledRejection", (error) => logger.error(error));
