import { Error, type mut, type uint32 } from "@platform/core";
import { scalarAt, sliceUnits, unitLength } from "@platform/strings";
import { unitWidth } from "@platform/text";
import type { Writer } from "./writer.js";

// Mojo 1.3.0. Lexical keywords take backticks in all ordinary identifier positions.
// https://mojolang.static.modular.com/docs/reference/keywords/
// The convention position is handled separately by conventionWord below.
function reserved(text: string): boolean {
    return (
        text === "_" ||
        text === "False" ||
        text === "None" ||
        text === "Self" ||
        text === "True" ||
        text === "abi" ||
        text === "alias" ||
        text === "and" ||
        text === "as" ||
        text === "assert" ||
        text === "async" ||
        text === "await" ||
        text === "break" ||
        text === "case" ||
        text === "class" ||
        text === "comptime" ||
        text === "conforms_to" ||
        text === "continue" ||
        text === "def" ||
        text === "del" ||
        text === "elif" ||
        text === "else" ||
        text === "enum" ||
        text === "except" ||
        text === "extension" ||
        text === "finally" ||
        text === "fn" ||
        text === "for" ||
        text === "from" ||
        text === "global" ||
        text === "guard" ||
        text === "if" ||
        text === "import" ||
        text === "in" ||
        text === "is" ||
        text === "lambda" ||
        text === "let" ||
        text === "match" ||
        text === "nonlocal" ||
        text === "not" ||
        text === "or" ||
        text === "origin_of" ||
        text === "owned" ||
        text === "pass" ||
        text === "raise" ||
        text === "raises" ||
        text === "ref" ||
        text === "return" ||
        text === "struct" ||
        text === "thin" ||
        text === "trait" ||
        text === "try" ||
        text === "type_of" ||
        text === "union" ||
        text === "unified" ||
        text === "var" ||
        text === "where" ||
        text === "while" ||
        text === "with" ||
        text === "yield"
    );
}

// The word for a convention of an input. Mojo reads it as the convention also in backticks.
export function conventionWord(text: string): boolean {
    return text === "deinit" || text === "imm" || text === "mut" || text === "out" || text === "read";
}

function plainStart(scalar: uint32): boolean {
    return scalar === 0x5f || (scalar >= 0x41 && scalar <= 0x5a) || (scalar >= 0x61 && scalar <= 0x7a);
}

function plainNext(scalar: uint32): boolean {
    return plainStart(scalar) || (scalar >= 0x30 && scalar <= 0x39);
}

export function plain(text: string): boolean {
    const length = unitLength(text);
    for (let offset: uint32 = 0; offset < length; offset += 1) {
        const scalar = scalarAt(text, offset);
        if (scalar === null || !(offset === 0 ? plainStart(scalar) : plainNext(scalar))) {
            return false;
        }
    }
    return length !== 0 && !reserved(text);
}

// Every other name is written in backticks.
export function identifier(out: mut<Writer>, text: string): void {
    if (plain(text)) {
        return out.text(text);
    }
    out.text("`");
    out.text(text);
    out.text("`");
}

function digit(value: uint32): string {
    const text = sliceUnits("0123456789abcdef", value, value + 1);
    if (text === null) {
        throw new Error("Invalid hexadecimal digit");
    }
    return text;
}

function escape(scalar: uint32): string | null {
    if (scalar === 0x22) {
        return '\\"';
    }
    if (scalar === 0x5c) {
        return "\\\\";
    }
    if (scalar >= 0x20 && scalar !== 0x7f) {
        return null;
    }
    if (scalar === 0x09) {
        return "\\t";
    }
    if (scalar === 0x0a) {
        return "\\n";
    }
    return scalar === 0x0d ? "\\r" : "\\x";
}

function copyUnits(out: mut<Writer>, text: string, start: uint32, end: uint32): void {
    if (start === end) {
        return;
    }
    const part = sliceUnits(text, start, end);
    if (part === null) {
        throw new Error("Split a character of the output");
    }
    out.text(part);
}

export function quote(out: mut<Writer>, text: string): void {
    out.text('"');
    const length = unitLength(text);
    let start: uint32 = 0;
    let offset: uint32 = 0;
    while (offset < length) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) {
            throw new Error("Unpaired surrogate in the output");
        }
        const escaped = escape(scalar);
        if (escaped !== null) {
            copyUnits(out, text, start, offset);
            out.text(escaped);
            if (escaped === "\\x") {
                out.text(digit(scalar / 16));
                out.text(digit(scalar % 16));
            }
            start = offset + 1;
        }
        offset += unitWidth(scalar);
    }
    copyUnits(out, text, start, length);
    out.text('"');
}
