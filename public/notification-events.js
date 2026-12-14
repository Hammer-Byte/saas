/** Client mirror of server notification catalog (keys / categories). */
window.NOTIFICATION_EVENT_KEYS = {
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

window.NOTIFICATION_CATEGORIES = [
    { id: "gem", label: "GEM" },
    { id: "tasks", label: "Tasks" },
    { id: "inquiries", label: "Inquiries" },
    { id: "jobs", label: "Jobs" },
    { id: "consultations", label: "Consultations" },
];
