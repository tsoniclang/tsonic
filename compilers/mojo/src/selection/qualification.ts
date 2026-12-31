import type { Spelling } from "./spelling.js";
import type { TextIndex } from "@base/text/text-index";
import { Error, type mut, type uint32 } from "@platform/core";
import { findUnits, sliceUnits, unitLength } from "@platform/strings";
import { concat } from "../platform/format.js";

const folder = "tsonic_program";

function part(text: string, start: uint32, end: uint32): string {
    const result = sliceUnits(text, start, end);
    if (result === null) {
        throw new Error("Split a character of a path");
    }
    return result;
}

// The text with another one in every place of `old`.
function exchanged(text: string, old: string, other: string): string {
    let result = "";
    let start: uint32 = 0;
    while (true) {
        const found = findUnits(text, old, start);
        if (found === null) {
            return concat(result, part(text, start, unitLength(text)));
        }
        result = concat(concat(result, part(text, start, found)), other);
        start = found + unitLength(old);
    }
}

// A dot separates native components. A backtick cannot occur within a quoted identifier.
export function pathOf(path: string, spelling: Spelling): string {
    let result = folder;
    let start: uint32 = 0;
    while (true) {
        const end = findUnits(path, "/", start);
        const component = part(path, start, end ?? unitLength(path));
        const styled = spelling.value(component);
        const legal = exchanged(exchanged(styled === "" ? component : styled, ".", "_"), "`", "_");
        result = concat(concat(result, "."), legal);
        if (end === null) {
            return result;
        }
        start = end + 1;
    }
}

// All folders in a path, from the outermost one.
export function folders(known: mut<TextIndex>, path: string): void {
    let end = findUnits(path, ".", 0);
    while (end !== null) {
        known.intern(part(path, 0, end));
        end = findUnits(path, ".", end + 1);
    }
}

// Where the file is in the output.
export function filePath(path: string): string {
    return concat(exchanged(path, ".", "/"), ".mojo");
}
