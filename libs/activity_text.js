const ACTIVITY_MAX_LENGTH = 512;

export function truncateActivity(activity) {
    const text = String(activity || "").trim();
    if (!text) {
        return null;
    }
    if (text.length <= ACTIVITY_MAX_LENGTH) {
        return text;
    }
    return `${text.slice(0, ACTIVITY_MAX_LENGTH - 3)}...`;
}

export function notePreview(value) {
    const text = String(value || "")
        .trim()
        .replace(/\s+/g, " ");
    if (!text) return "";
    return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}
