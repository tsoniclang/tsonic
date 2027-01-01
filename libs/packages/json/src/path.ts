import { next as textNext, code, slice, start } from "common:text";
import type { Output } from "./output";
import type { Sink } from "./sink";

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

// The short texts of code generation. The compiler evaluates them, so they use no native builder.
class Quoted implements Output {
    text: string;

    constructor() {
        this.text = "";
    }

    add(this: mut<Quoted>, part: string): void {
        this.text += part;
    }
}

function appendEscape<T extends Output>(text: mut<T>, c: uint32): void {
    if (c === 34) {
        text.add('\\"');
    } else if (c === 92) {
        text.add("\\\\");
    } else if (c === 10) {
        text.add("\\n");
    } else if (c === 13) {
        text.add("\\r");
    } else if (c === 9) {
        text.add("\\t");
    } else if (c === 8) {
        text.add("\\b");
    } else if (c === 12) {
        text.add("\\f");
    } else {
        text.add("\\u00");
        text.add(hex(c / 16));
        text.add(hex(c % 16));
    }
}

// Code generation can iterate scalars without calling a native position provider.
export function quote(s: string): string {
    let text = new Quoted();
    text.add('"');
    for (const scalar of s) {
        if (escaped(scalar.code)) {
            appendEscape(text, scalar.code);
        } else {
            text.add(`${scalar}`);
        }
    }
    text.add('"');
    return text.text;
}

// Copy the writer's unchanged spans together.
export function appendEscaped(text: mut<Sink>, s: string): void {
    text.add('"');
    let from = s.start();
    let at = from;
    while (true) {
        const c = s.code(at);
        const next = s.textNext(at);
        if (c === null || next === null) {
            break;
        }
        if (escaped(c)) {
            if (from.compare(at) !== 0) {
                text.add(s.slice(from, at));
            }
            appendEscape(text, c);
            from = next;
        }
        at = next;
    }
    if (from.compare(at) !== 0) {
        text.add(s.slice(from, at));
    }
    text.add('"');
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
