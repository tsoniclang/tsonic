import type { mut, uint32 } from "../../platform/core.js";
import { findUnits, lastUnits, sliceUnits, startsAt, unitLength } from "../../platform/strings.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";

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

function directories(output: mut<List<string>>, text: string, end: uint32): boolean {
    let start: uint32 = 0;
    while (start < end) {
        const separator = findUnits(text, "/", start);
        if (separator === null || separator === start || separator >= end) {
            return false;
        }
        const part = sliceUnits(text, start, separator + 1);
        if (part === null) {
            return false;
        }
        if (part === "../") {
            if (rowCount(output) === 0) {
                return false;
            }
            popRow(output);
        } else if (part !== "./") {
            appendRow(output, part);
        }
        start = separator + 1;
    }
    return true;
}

export function validEnding(ending: string): boolean {
    return (
        unitLength(ending) > 1 &&
        startsAt(ending, 0, ".") &&
        ending !== ".ts" &&
        validSeparators(ending) &&
        findUnits(ending, "/", 0) === null &&
        findUnits(ending, ".", 1) === null
    );
}

export function nativePath(text: string, ending: string | null): boolean {
    if (ending === null) {
        return false;
    }
    const length = unitLength(text);
    const size = unitLength(ending);
    return length > size && startsAt(text, length - size, ending);
}

// Library names and explicit files share the reader. A file key is already relative to the source root.
export function validMapping(text: string, ending: string | null): boolean {
    if (!relative(text)) {
        return validPackagePath(text);
    }
    if (!nativePath(text, ending)) {
        return false;
    }
    const path = sourcePath("", text, true);
    return path !== null && text === path;
}

export function sourcePath(importer: string, text: string, native: boolean): string | null {
    const length = unitLength(text);
    if (!relative(text) || !validSeparators(text)) {
        return null;
    }
    const start = basename(text);
    // Preserve the written extension of a native import.
    const ended = !native && length >= 3 && (startsAt(text, length - 3, ".js") || startsAt(text, length - 3, ".ts"));
    const name = start >= length ? null : sliceUnits(text, start, ended ? length - 3 : length);
    if (name === null || name === "" || name === "." || name === "..") {
        return null;
    }
    let parts = createList<string>();
    if (!directories(parts, importer, basename(importer)) || !directories(parts, text, start)) {
        return null;
    }
    let output = createText();
    if (native) {
        appendText(output, "./");
    }
    for (let i: uint32 = 0; i < rowCount(parts); i += 1) {
        appendText(output, rowAt(parts, i));
    }
    appendText(output, name);
    if (!native) {
        appendText(output, ".ts");
    }
    return finishText(output);
}
