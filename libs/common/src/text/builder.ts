import { fromCode } from "./scalars";

// A text that grows by many parts. The caller transfers the builder when it asks for the finished text.
export class Builder {
    text: string;

    constructor() {
        this.text = "";
    }

    add(this: mut<Builder>, part: string): void {
        this.text += part;
    }

    append(this: mut<Builder>, scalar: uint32): void {
        const text = fromCode(scalar);
        if (text === null) {
            throw new Error("Expected a Unicode scalar");
        }
        this.text += text;
    }

    finish(this: owned<Builder>): string {
        const { text } = move(this);
        return text;
    }
}
