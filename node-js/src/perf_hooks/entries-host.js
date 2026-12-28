export function readNodeEntryDetail(entry) {
    const detail = entry.detail;
    return typeof detail === "string" ? detail : null;
}
