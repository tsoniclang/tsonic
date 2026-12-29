// Building a text. The last part can be taken away again.
export class TextPieces {
    parts: string[];

    constructor() {
        this.parts = [];
    }
}

export function createText(): TextPieces {
    return new TextPieces();
}

export function appendText(output: mut<TextPieces>, part: string): void {
    if (part !== "") {
        output.parts.add(part);
    }
}

export function appendScalar(output: mut<TextPieces>, scalar: uint32): void {
    const text = string.fromCode(scalar);
    if (text === null) {
        throw new Error("Expected a Unicode scalar");
    }
    output.parts.add(text);
}

export function finishText(output: TextPieces): string {
    return output.parts.join("");
}

export function removePart(output: mut<TextPieces>): boolean {
    return output.parts.pop() !== null;
}
