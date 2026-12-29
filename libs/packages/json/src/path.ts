import { fromCode, slice, start } from "common:text";
export const maxDepth: uint32 = 1000;
export const depthMessage: string = "nested more than 1000 deep";

function hex(n: uint32): string {
    const digit = fromCode(n < 10 ? 48 + n : 87 + n);
    if (digit === null) {
        throw new Error("A JSON escape digit must be ASCII");
    }
    return digit;
}

// Copy unchanged spans together. A control character is never emitted literally.
export function quote(s: string): string {
    let text = "";
    appendEscaped(text, s);
    return text;
}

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
        if (c < 32 || c === 34 || c === 92) {
            if (from.compare(at) !== 0) {
                text += s.slice(from, at);
            }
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
