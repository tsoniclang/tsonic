import { rowAt, rowCount } from "@platform/list";
import type { List } from "@platform/list";
import { appendText, createText, finishText, type TextPieces } from "@platform/unicode";
import type { mut, uint32 } from "@platform/core";

// Text only grows. Nothing is read back or indented a second time.
export class Writer {
    private pieces: TextPieces;
    depth: uint32;

    constructor() {
        this.pieces = createText();
        this.depth = 0;
    }

    text(this: mut<Writer>, part: string): void {
        appendText(this.pieces, part);
    }

    line(this: mut<Writer>): void {
        this.text("\n");
        for (let level: uint32 = 0; level < this.depth; level += 1) {
            this.text("    ");
        }
    }

    before(this: mut<Writer>, lines: List<string>): void {
        for (let i: uint32 = 0; i < rowCount(lines); i += 1) {
            const line = rowAt(lines, i);
            this.text(line === "" ? "#" : "# ");
            this.text(line);
            this.line();
        }
    }

    after(this: mut<Writer>, lines: List<string>): void {
        for (let i: uint32 = 0; i < rowCount(lines); i += 1) {
            if (i === 0) {
                this.text("  ");
            } else {
                this.line();
            }
            const line = rowAt(lines, i);
            this.text(line === "" ? "#" : "# ");
            this.text(line);
        }
    }

    finish(this: mut<Writer>): string {
        return finishText(this.pieces);
    }
}
