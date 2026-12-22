import { invalidRange, isUint32, type mut, type uint32 } from "./core.js";

const start = /^\p{ID_Start}$/u;
const continuation = /^\p{ID_Continue}$/u;

function validScalar(scalar: uint32): boolean {
    return isUint32(scalar) && scalar <= 0x10ffff && (scalar < 0xd800 || scalar > 0xdfff);
}

export function unicodeStart(scalar: uint32): boolean {
    return validScalar(scalar) && start.test(String.fromCodePoint(scalar));
}

export function unicodeContinue(scalar: uint32): boolean {
    return validScalar(scalar) && continuation.test(String.fromCodePoint(scalar));
}

class TextPieces {
    readonly #parts: string[] = [];

    private constructor() {}

    static createText(): TextPieces { return new TextPieces(); }

    static appendText(output: mut<TextPieces>, part: string): void {
        if (part !== "") output.#parts.push(part);
    }

    static appendScalar(output: mut<TextPieces>, scalar: uint32): void {
        if (!validScalar(scalar)) invalidRange("Expected a Unicode scalar");
        output.#parts.push(String.fromCodePoint(scalar));
    }

    static removePart(output: mut<TextPieces>): boolean {
        return output.#parts.pop() !== undefined;
    }

    static finishText(output: TextPieces): string {
        return output.#parts.join("");
    }
}

export type { TextPieces };
export const createText = TextPieces.createText;
export const appendText = TextPieces.appendText;
export const appendScalar = TextPieces.appendScalar;
export const removePart = TextPieces.removePart;
export const finishText = TextPieces.finishText;
