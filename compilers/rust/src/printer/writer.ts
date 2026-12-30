import { createList, type List } from "@platform/list";
import type { Authored } from "./files.js";
import { appendText, createText, finishText, type TextPieces } from "@platform/unicode";
import { type mut, type uint32 } from "@platform/core";

// Text only grows. Nothing is read back or indented a second time.
export class Writer {
    private pieces: TextPieces;
    private suffix: TextPieces | null;
    private usesExecutor: boolean;
    authored: List<Authored>;
    lineNumber: uint32;
    depth: uint32;
    surface: boolean;
    direct: boolean;
    ownsExecutor: boolean;
    inPrefix: boolean;
    // The body of a ready task ends in its label with the delivery itself.
    inReady: boolean;
    forwarding: uint32 | null;

    constructor() {
        this.pieces = createText();
        this.suffix = null;
        this.usesExecutor = false;
        this.authored = createList<Authored>();
        this.lineNumber = 1;
        this.surface = false;
        this.direct = false;
        this.ownsExecutor = false;
        this.inPrefix = false;
        this.inReady = false;
        this.forwarding = null;
        this.depth = 0;
    }

    executor(this: mut<Writer>): void {
        if (this.ownsExecutor) {
            this.text("&");
        }
        this.executorName();
    }

    executorName(this: mut<Writer>): void {
        this.usesExecutor = true;
        this.text("ts0_executor");
    }

    beginExecutor(this: mut<Writer>): void {
        this.suffix = createText();
        this.usesExecutor = false;
    }

    endExecutor(this: mut<Writer>): void {
        if (this.suffix !== null) {
            const body = finishText(this.suffix);
            this.suffix = null;
            appendText(this.pieces, this.usesExecutor ? "ts0_executor" : "_");
            appendText(this.pieces, body);
        }
    }

    text(this: mut<Writer>, part: string): void {
        if (this.suffix !== null) {
            appendText(this.suffix, part);
        } else {
            appendText(this.pieces, part);
        }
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
