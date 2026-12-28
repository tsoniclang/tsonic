// The caller transfers the builder when it asks for the finished text.
export class Builder {
    private parts: string[];

    constructor() { this.parts = []; }

    append(this: mut<Builder>, scalar: uint32): void {
        const text = string.fromCode(scalar);
        if (text === null) throw new Error("Expected a Unicode scalar");
        this.parts.add(text);
    }

    text(): string { return this.parts.join(""); }
}

export function builder(): Builder { return new Builder(); }

export function appendScalar(output: mut<Builder>, scalar: uint32): void { output.append(scalar); }

export function finish(output: owned<Builder>): string { return output.text(); }
