import { createList, type List } from "@platform/list";
import type { Authored } from "./files.js";
import { appendText, createText, finishText, type TextPieces } from "@platform/unicode";
import { type mut, type uint32 } from "@platform/core";

// Text only grows. Nothing is read back or indented a second time.
export class Writer {
    private pieces: TextPieces;
    authored: List<Authored>;
    lineNumber: uint32;
    depth: uint32;
    surface: boolean;
    direct: boolean;
    ownsExecutor: boolean;
    forwarding: uint32 | null;

    constructor() {
        this.pieces = createText();
        this.authored = createList<Authored>();
        this.lineNumber = 1;
        this.surface = false;
        this.direct = false;
        this.ownsExecutor = false;
        this.forwarding = null;
        this.depth = 0;
    }

    executor(this: mut<Writer>): void {
        if (this.ownsExecutor) {
            this.text("&");
        }
        this.text("ts0_executor");
    }

    text(this: mut<Writer>, part: string): void {
        appendText(this.pieces, part);
    }

    line(this: mut<Writer>): void {
        this.text("\n");
        this.lineNumber += 1;
        for (let level: uint32 = 0; level < this.depth; level += 1) {
            this.text("    ");
        }
    }

    finish(): string {
        return finishText(this.pieces);
    }
}
