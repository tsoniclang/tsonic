import { readFileSync } from "node:fs";

// The text of a source: a string, a list of lines, a file of the corpus, or parts that can repeat.
export function textOf(source) {
    if (typeof source === "string") return source;
    if (Array.isArray(source)) return source.join("\n");
    if (source.file !== undefined) return readFileSync(new URL("corpus/" + source.file, import.meta.url), "utf8");
    return source.parts.map(part => typeof part === "string" ? part : repeated(part)).join("");
}

// `{i}` is the position of the repetition, `{i+1}` a later number and `{399-i}` a number that falls.
export function positioned(text, i) {
    return text.replace(/\{i([+-]\d+)?\}|\{(\d+)-i\}/g, (_, shift, from) => String(from === undefined ? i + Number(shift ?? 0) : Number(from) - i));
}

function repeated({ repeat, times }) {
    return Array.from({ length: times }, (_, i) => positioned(repeat, i)).join("");
}

// What `at` shows of a place in a text.
export function excerpt(text, start, end) {
    const place = text.slice(start, end);
    return place.length > 40 ? place.slice(0, 40) + "…" : place;
}
