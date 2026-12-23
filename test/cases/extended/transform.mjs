import { readFile } from "node:fs/promises";
import { readCases } from "../read.mjs";
import { textOf } from "../text.mjs";

// One astral character, a non-ASCII letter and a CRLF distinguish UTF-16 positions from
// code point counts, UTF-8 byte counts and offsets in newline-normalized input.
const prefix = "/* λ🌍 */\r\n";

function shift(place) {
    return { ...place, start: place.start + prefix.length, end: place.end + prefix.length };
}

function prepend(content) {
    const source = textOf(content.source);
    if (source.startsWith("\uFEFF") || source.startsWith("#!")) return null;
    const changed = { ...content, source: prefix + source };
    if (content.refused) {
        changed.refused = content.refused.map(row => ({ ...shift(row), related: (row.related ?? []).map(shift) }));
    }
    return changed;
}

// Keep roots, specifier mappings and module identities fixed. A contract may encode source
// positions, so only the shorthand source form gets new text.
function transform(content) {
    if (content.cuts || content.limits || content.limited || content.invalid) return null;
    if (content.source !== undefined) return prepend(content);
    if (content.modules.length < 2) return null;
    return { ...content, modules: [...content.modules].reverse() };
}

export async function variants() {
    const agreed = new Set((await readFile(new URL("../agreed.txt", import.meta.url), "utf8")).split("\n"));
    const rows = [];
    for (const { name, content } of await readCases()) {
        if (!agreed.has(name)) continue;
        const changed = transform(content);
        if (changed) rows.push({ name, content: changed });
    }
    return rows;
}
