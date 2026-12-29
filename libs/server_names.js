export function asNameList(value) {
    if (!Array.isArray(value)) {
        return [];
    }
    return value.map((item) => String(item || "").trim()).filter(Boolean);
}
