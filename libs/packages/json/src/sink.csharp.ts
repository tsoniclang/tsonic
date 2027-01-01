import { StringBuilder } from "System.Text";
import type { Output } from "./output";

// Adding to a string of .NET copies it, so the parts go into its builder.
export class Sink implements Output {
    private text: StringBuilder;

    constructor() {
        this.text = new StringBuilder();
    }

    add(this: mut<Sink>, part: string): void {
        this.text.Append(part);
    }

    content(): string {
        return this.text.ToString();
    }

    finish(this: owned<Sink>): string {
        return this.text.ToString();
    }
}
