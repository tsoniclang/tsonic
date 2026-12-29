import type { TextIndex } from "@base/text/text-index";
import { Error, type mut, type uint32 } from "@platform/core";
import { findUnits, sliceUnits, unitLength } from "@platform/strings";
import type { Program } from "@program/rows/program";
import type { ModuleId } from "@source/project";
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

// The defining path disambiguates public spellings, including two roots that export different types by one name.
export function qualified(program: Program, module: ModuleId, name: string): string {
    const home = program.module(module);
    const path = pathOf(home.packageInstance, home.name);
    return concat(concat(exchanged(path, ".", "_"), "_"), name);
}

// `src/a.b.ts` of the package `@x/y` is `tsonic_program.@x.y.src.a_b`. A point can only separate names, and the names are
// written in backticks, which they cannot contain.
export function pathOf(packageInstance: string, module: string): string {
    // The declarations of the language itself.
    if (module === "") {
        return concat(folder, ".library");
    }
    const length = unitLength(module);
    const source = length > 3 && part(module, length - 3, length) === ".ts" ? part(module, 0, length - 3) : module;
    const plain = exchanged(exchanged(concat(concat(packageInstance, "/"), source), ".", "_"), "`", "_");
    return concat(concat(folder, "."), exchanged(plain, "/", "."));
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
