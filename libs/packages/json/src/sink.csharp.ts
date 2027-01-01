import { StringBuilder } from "System.Text";
import { appendEscaped } from "./path";

// Adding to a string of .NET copies it, so the parts go into its builder.
export class Sink {
    private text: StringBuilder;

    constructor() {
        this.text = new StringBuilder();
    }

    add(this: mut<Sink>, part: string): void {
        this.text.Append(part);
    }

    escaped(this: mut<Sink>, s: string): void {
        let quoted = "";
        appendEscaped(quoted, s);
        this.text.Append(quoted);
    }

    content(): string {
        return this.text.ToString();
    }

    finish(this: owned<Sink>): string {
        return this.text.ToString();
    }
}
