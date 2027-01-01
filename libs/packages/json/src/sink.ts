import { appendEscaped } from "./path";

// The written text. It grows by many small parts.
export class Sink {
    text: string;

    constructor() {
        this.text = "";
    }

    add(this: mut<Sink>, part: string): void {
        this.text += part;
    }

    escaped(this: mut<Sink>, s: string): void {
        appendEscaped(this.text, s);
    }

    content(): string {
        return this.text;
    }

    finish(this: owned<Sink>): string {
        const { text } = move(this);
        return text;
    }
}
