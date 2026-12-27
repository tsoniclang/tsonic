import { appendText, createText, finishText, type TextPieces } from "@platform/unicode";
import type { mut, uint32 } from "@platform/core";

// Text only grows. Nothing is read back or indented a second time.
export class Writer {
    private pieces: TextPieces;
    depth: uint32;
    handler: string;
    cursor: boolean;
    surface: boolean;

    constructor() {
        this.pieces = createText();
        this.surface = false;
        this.cursor = false;
        this.depth = 0;
        this.handler = "";
    }

    text(this: mut<Writer>, part: string): void { appendText(this.pieces, part); }

    line(this: mut<Writer>): void {
        this.text("\n");
        for (let level: uint32 = 0; level < this.depth; level += 1) this.text("    ");
    }

    finish(): string { return finishText(this.pieces); }
}
