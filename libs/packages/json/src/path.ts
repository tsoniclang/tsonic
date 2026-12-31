import { slice, start } from "common:text";
export const maxDepth: uint32 = 1000;
export const depthMessage: string = "nested more than 1000 deep";

function hex(n: uint32): string {
    if (n > 15) {
        throw new Error("A JSON escape digit must be ASCII");
    }
    const digit: uint32 = n < 10 ? 48 + n : 87 + n;
    return `${char(digit)}`;
}

function escaped(c: uint32): boolean {
    return c < 32 || c === 34 || c === 92;
}

function appendEscape(text: mut<string>, c: uint32): void {
    if (c === 34) {
        text += '\\"';
    } else if (c === 92) {
        text += "\\\\";
    } else if (c === 10) {
        text += "\\n";
    } else if (c === 13) {
        text += "\\r";
    } else if (c === 9) {
        text += "\\t";
    } else if (c === 8) {
        text += "\\b";
    } else if (c === 12) {
        text += "\\f";
    } else {
        text += "\\u00" + hex(c / 16) + hex(c % 16);
    }
}

// Code generation can iterate scalars without calling a native position provider.
export function quote(s: string): string {
    let text = '"';
    for (const scalar of s) {
        if (escaped(scalar.code)) {
            appendEscape(text, scalar.code);
        } else {
            text += `${scalar}`;
        }
    }
    text += '"';
    return text;
}

// Copy the writer's unchanged spans together.
export function appendEscaped(text: mut<string>, s: string): void {
    text += '"';
    let from = s.start();
    let at = from;
    while (true) {
        const c = at.code();
        const next = at.next();
        if (c === null || next === null) {
            break;
        }
        if (escaped(c)) {
            if (from.compare(at) !== 0) {
                text += s.slice(from, at);
            }
            appendEscape(text, c);
            from = next;
        }
        at = next;
    }
    if (from.compare(at) !== 0) {
        text += s.slice(from, at);
    }
    text += '"';
}

export function field(name: string): string {
    let first = true;
    for (const c of name) {
        if (!(
            c.code === 95 ||
            c.code === 36 ||
            (c.code >= 65 && c.code <= 90) ||
            (c.code >= 97 && c.code <= 122) ||
            (!first && c.code >= 48 && c.code <= 57)
        )) {
            return "[" + quote(name) + "]";
        }
        first = false;
    }
    return first ? '[""]' : "." + name;
}
