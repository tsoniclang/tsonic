import { scalarAt, sliceUnits, unitLength } from "@platform/strings";
import { unitWidth } from "@platform/text";
import { identifierPart, identifierStart } from "@syntax/tokens/characters";
import { Error, type mut, type uint32 } from "@platform/core";
import type { Tree } from "../tree/tree.js";
import { afterNote } from "../tree/mark.js";
import type { Writer } from "./writer.js";

// Strict module code reserves these as names of bindings. All of them can name a member.
function reserved(text: string): boolean {
    return (
        text === "arguments" ||
        text === "await" ||
        text === "break" ||
        text === "case" ||
        text === "catch" ||
        text === "class" ||
        text === "const" ||
        text === "continue" ||
        text === "debugger" ||
        text === "default" ||
        text === "delete" ||
        text === "do" ||
        text === "else" ||
        text === "enum" ||
        text === "eval" ||
        text === "export" ||
        text === "extends" ||
        text === "false" ||
        text === "finally" ||
        text === "for" ||
        text === "function" ||
        text === "if" ||
        text === "implements" ||
        text === "import" ||
        text === "in" ||
        text === "instanceof" ||
        text === "interface" ||
        text === "let" ||
        text === "new" ||
        text === "null" ||
        text === "package" ||
        text === "private" ||
        text === "protected" ||
        text === "public" ||
        text === "return" ||
        text === "static" ||
        text === "super" ||
        text === "switch" ||
        text === "this" ||
        text === "throw" ||
        text === "true" ||
        text === "try" ||
        text === "typeof" ||
        text === "var" ||
        text === "void" ||
        text === "while" ||
        text === "with" ||
        text === "yield"
    );
}

// An IdentifierName of ECMAScript.
export function memberName(text: string): boolean {
    const first = scalarAt(text, 0);
    if (first === null || !identifierStart(first)) {
        return false;
    }
    const length = unitLength(text);
    let offset = unitWidth(first);
    while (offset < length) {
        const scalar = scalarAt(text, offset);
        if (scalar === null || !identifierPart(scalar)) {
            return false;
        }
        offset += unitWidth(scalar);
    }
    return true;
}

export function bindingName(text: string): boolean {
    return memberName(text) && !reserved(text);
}

// An exported alias also needs to parse as a type reference. Some contextual words start
// a type operator, and primitive type names cannot be rebound. Keep globalThis for built-ins.
export function aliasName(text: string): boolean {
    return (
        bindingName(text) &&
        text !== "as" &&
        text !== "infer" &&
        text !== "keyof" &&
        text !== "readonly" &&
        text !== "unique" &&
        text !== "intrinsic" &&
        text !== "any" &&
        text !== "bigint" &&
        text !== "boolean" &&
        text !== "never" &&
        text !== "number" &&
        text !== "object" &&
        text !== "string" &&
        text !== "symbol" &&
        text !== "undefined" &&
        text !== "unknown" &&
        text !== "globalThis"
    );
}

function digit(value: uint32): string {
    const text = sliceUnits("0123456789abcdef", value, value + 1);
    if (text === null) {
        throw new Error("Invalid hexadecimal digit");
    }
    return text;
}

// The line separators are valid in strings, but not in every tool that reads the output.
function escape(scalar: uint32): string | null {
    if (scalar === 0x22) {
        return '\\"';
    }
    if (scalar === 0x5c) {
        return "\\\\";
    }
    if (scalar === 0x2028) {
        return "\\u2028";
    }
    if (scalar === 0x2029) {
        return "\\u2029";
    }
    if (scalar >= 0x20) {
        return null;
    }
    if (scalar === 0x08) {
        return "\\b";
    }
    if (scalar === 0x09) {
        return "\\t";
    }
    if (scalar === 0x0a) {
        return "\\n";
    }
    if (scalar === 0x0c) {
        return "\\f";
    }
    if (scalar === 0x0d) {
        return "\\r";
    }
    return scalar < 16 ? "\\x0" : "\\x1";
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

function escapedText(out: mut<Writer>, text: string, comment: boolean): void {
    const length = unitLength(text);
    let start: uint32 = 0;
    let offset: uint32 = 0;
    while (offset < length) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) {
            throw new Error("Unpaired surrogate in the output");
        }
        const next = offset + unitWidth(scalar);
        const closes = comment && scalar === 42 && (scalarAt(text, next) ?? 0) === 47;
        const escaped: string | null = closes ? "\\u002a" : comment && scalar === 0x22 ? null : escape(scalar);
        if (escaped !== null) {
            copyUnits(out, text, start, offset);
            out.text(escaped);
            if (escaped === "\\x0" || escaped === "\\x1") {
                out.text(digit(scalar % 16));
            }
            start = next;
        }
        offset = next;
    }
    copyUnits(out, text, start, length);
}

export function quote(out: mut<Writer>, text: string): void {
    out.text('"');
    escapedText(out, text, false);
    out.text('"');
}

export function deprecation(out: mut<Writer>, name: string | null, message: string): void {
    out.text("/** ");
    if (name !== null) {
        out.text("@name ");
        escapedText(out, name, true);
        out.line();
        out.text(" * ");
    }
    out.text("@deprecated ");
    escapedText(out, message, true);
    out.text(" */");
}

export function comments(out: mut<Writer>, tree: Tree, place: uint32, position: uint32, inline: boolean): void {
    const group = tree.annotations(place, position);
    if (group === null) {
        return;
    }
    out.mark(0, null);
    for (let i: uint32 = 0; i < group.count; i += 1) {
        const note = tree.comments.at(tree.comments.item(group, i));
        const block = note.doc || inline || place === afterNote;
        if (place === afterNote) {
            out.text(" ");
        }
        if (block) {
            out.text(note.doc ? "/** " : "/* ");
        }
        for (let j: uint32 = 0; j < note.lines.count; j += 1) {
            if (j !== 0) {
                out.line();
                if (block) {
                    out.text(" * ");
                }
            }
            if (!block) {
                out.text("// ");
            }
            escapedText(out, tree.lines.at(tree.lines.item(note.lines, j)), true);
        }
        if (block) {
            out.text(" */");
        }
        if (place !== afterNote) {
            if (inline) {
                out.text(" ");
            } else {
                out.line();
            }
        }
    }
}
