import { readCases } from "../cases/read.mjs";
import { textOf } from "../cases/text.mjs";
import { observed } from "./observations.mjs";

// A non-BMP character and a CRLF distinguish UTF-16 offsets from byte, code point and normalized line counts.
const prefix = "/* λ🌍 */\r\n";

function shift(place) {
    return { ...place, start: place.start + prefix.length, end: place.end + prefix.length };
}

function prepend(content, source, bytes) {
    const changed = { ...content, source, limits: { bytes } };
    if (content.refused) {
        changed.refused = content.refused.map(row => ({ ...shift(row), related: (row.related ?? []).map(shift) }));
    }
    return changed;
}

export async function variants(groups) {
    const projects = new Map();
    for (const { name, content } of await readCases()) {
        if (content.cuts || content.limits || content.limited || content.invalid) continue;
        if (content.source === undefined) {
            // A contract can contain source positions. Only change the order of the modules.
            if (groups.includes("variants") && content.modules.length > 1) {
                projects.set("variants/" + name, () => observed({ ...content, modules: [...content.modules].reverse() }));
            }
            continue;
        }
        const text = textOf(content.source);
        if (text.startsWith("\uFEFF") || text.startsWith("#!")) continue;
        const source = prefix + text, bytes = Buffer.byteLength(source);
        if (groups.includes("variants")) projects.set("variants/" + name, () => observed(prepend(content, source, bytes)));
        if (groups.includes("budgets")) {
            projects.set("budgets/" + name, () => observed({
                source, limits: { bytes: bytes - 1 }, limited: { dimension: "bytes", used: 0, requested: String(bytes) },
            }));
        }
    }
    return projects;
}
