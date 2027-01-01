import { replace } from "common:ownership";

// A text that grows. Only its end gives a string.
export class TextPieces {
    text: string;

    constructor() {
        this.text = "";
    }
}

export function createText(): TextPieces {
    return new TextPieces();
}

export function appendText(output: mut<TextPieces>, part: string): void {
    output.text += part;
}

export function appendScalar(output: mut<TextPieces>, scalar: uint32): void {
    const text = fromCode(scalar);
    if (text === null) {
        throw new Error("Expected a Unicode scalar");
    }
    output.text += text;
}

// Hands over the text. The builder is empty afterwards.
export function finishText(output: mut<TextPieces>): string {
    return replace(output.text, "");
}
