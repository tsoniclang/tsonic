// The caller transfers the builder when it asks for the finished text.
export class Builder {
    private parts: string[];

    constructor() { this.parts = []; }

    append(this: mut<Builder>, scalar: uint32): void {
        const text = string.fromCode(scalar);
        if (text === null) throw new Error("Expected a Unicode scalar");
        this.parts.add(text);
    }

    finish(this: owned<Builder>): string { return this.parts.join(""); }
}
