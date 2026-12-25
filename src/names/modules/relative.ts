import type { mut, uint32 } from "../../platform/core.js";
import { findUnits, lastUnits, sliceUnits, startsAt, unitLength } from "../../platform/strings.js";
import { appendText, createText, finishText, removePart, type TextPieces } from "../../platform/unicode.js";

export function relative(text: string): boolean {
    return text === "." || text === ".." || startsAt(text, 0, "./") || startsAt(text, 0, "../");
}

function validSeparators(text: string): boolean {
    return findUnits(text, "\\", 0) === null && findUnits(text, "\0", 0) === null;
}

export function validPackagePath(text: string): boolean {
    return text !== "" && !relative(text) && !startsAt(text, 0, "/") && validSeparators(text);
}

function basename(text: string): uint32 {
    const slash = lastUnits(text, "/");
    return slash === null ? 0 : slash + 1;
}

function directories(output: mut<TextPieces>, text: string, end: uint32): boolean {
    let start: uint32 = 0;
    while (start < end) {
        const separator = findUnits(text, "/", start);
        if (separator === null || separator === start || separator >= end) return false;
        const part = sliceUnits(text, start, separator + 1);
        if (part === null) return false;
        if (part === "../") {
            if (!removePart(output)) return false;
        } else if (part !== "./") appendText(output, part);
        start = separator + 1;
    }
    return true;
}

export function sourcePath(importer: string, text: string): string | null {
    const length = unitLength(text);
    if (!relative(text) || !validSeparators(text)) return null;
    const start = basename(text);
    // `./a`, `./a.ts` and `./a.js` are the same module. Any other ending belongs to the name.
    const ended = length >= 3 && (startsAt(text, length - 3, ".js") || startsAt(text, length - 3, ".ts"));
    const name = start >= length ? null : sliceUnits(text, start, ended ? length - 3 : length);
    if (name === null || name === "" || name === "." || name === "..") return null;
    let output = createText();
    if (!directories(output, importer, basename(importer)) || !directories(output, text, start)) return null;
    appendText(output, name);
    appendText(output, ".ts");
    return finishText(output);
}
