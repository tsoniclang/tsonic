import type { Output } from "./output";

// The written text. It grows by many small parts.
export class Sink implements Output {
    text: string;

    constructor() {
        this.text = "";
    }

    add(this: mut<Sink>, part: string): void {
        this.text += part;
    }

    content(): string {
        return this.text;
    }

    finish(this: owned<Sink>): string {
        const { text } = move(this);
        return text;
    }
}
