import { readFileSync } from "node:fs";

// The text of a source: a string, a list of lines, a file of the corpus, or parts that can repeat.
export function textOf(source, read = path => readFileSync(new URL("corpus/" + path, import.meta.url), "utf8")) {
    if (typeof source === "string") {
        return source;
    }
    if (Array.isArray(source)) {
        return source.join("\n");
    }
    if (source.file !== undefined) {
        return read(source.file);
    }
    return source.parts.map(part => (typeof part === "string" ? part : repeated(part, read))).join("");
}

// `{i}` is the position of the repetition, `{i+1}` a later number and `{399-i}` a number that falls.
export function positioned(text, i) {
    if (Array.isArray(text)) {
        return text.map(value => positioned(value, i));
    }
    if (text !== null && typeof text === "object") {
        return Object.fromEntries(Object.entries(text).map(([key, value]) => [key, positioned(value, i)]));
    }
    if (typeof text !== "string") {
        return text;
    }
    return text.replace(/\{i([+-]\d+)?\}|\{(\d+)-i\}/g, (_, shift, from) =>
        String(from === undefined ? i + Number(shift ?? 0) : Number(from) - i),
    );
}

function repeated({ repeat, times }, read) {
    const text = textOf(repeat, read);
    return Array.from({ length: times }, (_, i) => positioned(text, i)).join("");
}

// What `at` shows of a place in a text.
export function excerpt(text, start, end) {
    const place = text.slice(start, end);
    return place.length > 40 ? place.slice(0, 40) + "…" : place;
}
