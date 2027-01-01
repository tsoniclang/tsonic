import { StringBuilder } from "System.Text";
import { fromCode } from "./scalars";

// Adding to a string of .NET copies it, so the parts go into its builder.
export class Builder {
    private text: StringBuilder;

    constructor() {
        this.text = new StringBuilder();
    }

    add(this: mut<Builder>, part: string): void {
        this.text.Append(part);
    }

    append(this: mut<Builder>, scalar: uint32): void {
        const text = fromCode(scalar);
        if (text === null) {
            throw new Error("Expected a Unicode scalar");
        }
        this.text.Append(text);
    }

    finish(this: owned<Builder>): string {
        return this.text.ToString();
    }
}
