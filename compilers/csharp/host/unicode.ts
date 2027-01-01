import { StringBuilder } from "System.Text";

// A text that grows. Only its end gives a string.
export class TextPieces {
    text: StringBuilder;

    constructor() {
        this.text = new StringBuilder();
    }
}

export function createText(): TextPieces {
    return new TextPieces();
}

export function appendText(output: mut<TextPieces>, part: string): void {
    output.text.Append(part);
}

export function appendScalar(output: mut<TextPieces>, scalar: uint32): void {
    const text = fromCode(scalar);
    if (text === null) {
        throw new Error("Expected a Unicode scalar");
    }
    output.text.Append(text);
}

// Hands over the text. The builder is empty afterwards.
export function finishText(output: mut<TextPieces>): string {
    const text = output.text.ToString();
    output.text.Clear();
    return text;
}
