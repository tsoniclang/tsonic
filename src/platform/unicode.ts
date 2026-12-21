import type { mut, uint32 } from "./core.js";

const start = /^\p{ID_Start}$/u;
const continuation = /^\p{ID_Continue}$/u;

export function unicodeStart(scalar: uint32): boolean {
    return start.test(String.fromCodePoint(scalar));
}

export function unicodeContinue(scalar: uint32): boolean {
    return continuation.test(String.fromCodePoint(scalar));
}

export class TextPieces {
    private readonly parts: string[] = [];

    append(this: mut<TextPieces>, part: string): void {
        if (part !== "") this.parts.push(part);
    }

    appendScalar(this: mut<TextPieces>, scalar: uint32): void {
        this.parts.push(String.fromCodePoint(scalar));
    }

    finish(): string {
        return this.parts.join("");
    }
}
