import { scalarAt, sliceUnits, unitLength } from "@platform/strings";
import { unitWidth } from "@platform/text";
import { identifierPart, identifierStart } from "@syntax/tokens/characters";
import { Error, type mut, type uint32 } from "@platform/core";
import type { Tree } from "../tree/tree.js";
import { afterNote } from "../tree/mark.js";
import type { Writer } from "./writer.js";

// ECMAScript §§12.7.2, 13.1.1 and 14.1.1. A Unicode escape cannot make a reserved binding legal.
function keyword(text: string): string | null {
    if (text === "break") {
        return "_break";
    }
    if (text === "case") {
        return "_case";
    }
    if (text === "catch") {
        return "_catch";
    }
    if (text === "class") {
        return "_class";
    }
    if (text === "const") {
        return "_const";
    }
    if (text === "continue") {
        return "_continue";
    }
    if (text === "debugger") {
        return "_debugger";
    }
    if (text === "default") {
        return "_default";
    }
    if (text === "delete") {
        return "_delete";
    }
    if (text === "do") {
        return "_do";
    }
    if (text === "else") {
        return "_else";
    }
    if (text === "export") {
        return "_export";
    }
    if (text === "extends") {
        return "_extends";
    }
    if (text === "false") {
        return "_false";
    }
    if (text === "finally") {
        return "_finally";
    }
    if (text === "for") {
        return "_for";
    }
    if (text === "function") {
        return "_function";
    }
    if (text === "if") {
        return "_if";
    }
    if (text === "import") {
        return "_import";
    }
    if (text === "in") {
        return "_in";
    }
    if (text === "instanceof") {
        return "_instanceof";
    }
    if (text === "new") {
        return "_new";
    }
    if (text === "null") {
        return "_null";
    }
    if (text === "return") {
        return "_return";
    }
    if (text === "super") {
        return "_super";
    }
    if (text === "switch") {
        return "_switch";
    }
    if (text === "this") {
        return "_this";
    }
    if (text === "throw") {
        return "_throw";
    }
    if (text === "true") {
        return "_true";
    }
    if (text === "try") {
        return "_try";
    }
    if (text === "typeof") {
        return "_typeof";
    }
    if (text === "var") {
        return "_var";
    }
    if (text === "void") {
        return "_void";
    }
    if (text === "while") {
        return "_while";
    }
    if (text === "with") {
        return "_with";
    }
    return null;
}

export function escaped(text: string): string | null {
    if (text === "arguments") {
        return "_arguments";
    }
    if (text === "eval") {
        return "_eval";
    }
    return labelEscape(text);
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
    return memberName(text) && escaped(text) === null;
}

export function labelEscape(text: string): string | null {
    if (text === "await") {
        return "_await";
    }
    if (text === "enum") {
        return "_enum";
    }
    if (text === "implements") {
        return "_implements";
    }
    if (text === "interface") {
        return "_interface";
    }
    if (text === "let") {
        return "_let";
    }
    if (text === "package") {
        return "_package";
    }
    if (text === "private") {
        return "_private";
    }
    if (text === "protected") {
        return "_protected";
    }
    if (text === "public") {
        return "_public";
    }
    if (text === "static") {
        return "_static";
    }
    if (text === "yield") {
        return "_yield";
    }
    return keyword(text);
}

// Type names used in the TypeScript declaration module.
export function aliasEscape(text: string): string | null {
    if (text === "as") {
        return "_as";
    }
    if (text === "infer") {
        return "_infer";
    }
    if (text === "keyof") {
        return "_keyof";
    }
    if (text === "readonly") {
        return "_readonly";
    }
    if (text === "unique") {
        return "_unique";
    }
    if (text === "intrinsic") {
        return "_intrinsic";
    }
    if (text === "any") {
        return "_any";
    }
    if (text === "bigint") {
        return "_bigint";
    }
    if (text === "boolean") {
        return "_boolean";
    }
    if (text === "never") {
        return "_never";
    }
    if (text === "number") {
        return "_number";
    }
    if (text === "object") {
        return "_object";
    }
    if (text === "string") {
        return "_string";
    }
    if (text === "symbol") {
        return "_symbol";
    }
    if (text === "undefined") {
        return "_undefined";
    }
    if (text === "unknown") {
        return "_unknown";
    }
    if (text === "globalThis") {
        return "_globalThis";
    }
    return escaped(text);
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
