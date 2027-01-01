import { length16 } from "@platform/text";
import { appendText, createText, finishText, type TextPieces } from "@platform/unicode";
import type { mut, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Mark } from "../tree/mark.js";
import { Mapping, Spot } from "./mapping.js";

// Text only grows. Nothing is read back or indented a second time.
export class Writer {
    private pieces: TextPieces;
    private mapping: Mapping;
    private depth: uint32;
    // Where the text ends. A column counts units of UTF-16.
    private row: uint32;
    private column: uint32;

    constructor(home: string) {
        this.pieces = createText();
        this.mapping = new Mapping(home);
        this.depth = 0;
        this.row = 0;
        this.column = 0;
    }

    // A text without a line break.
    text(this: mut<Writer>, part: string): void {
        appendText(this.pieces, part);
        this.column += length16(part);
    }

    // What follows comes from the mark with this number, or from none for zero.
    mark(this: mut<Writer>, number: uint32, mark: Mark | null): void {
        this.mapping.segment(new Spot(this.row, this.column), number, mark);
    }

    breakLine(this: mut<Writer>): void {
        appendText(this.pieces, "\n");
        this.row += 1;
        this.column = 0;
    }

    line(this: mut<Writer>): void {
        this.breakLine();
        for (let level: uint32 = 0; level < this.depth; level += 1) {
            this.text("    ");
        }
    }

    open(this: mut<Writer>): void {
        this.text("{");
        this.depth += 1;
    }

    close(this: mut<Writer>): void {
        this.depth -= 1;
        this.line();
        this.text("}");
    }

    finish(this: mut<Writer>): string {
        return finishText(this.pieces);
    }
    paths(): List<string> | null {
        return this.mapping.paths();
    }
    mappings(this: mut<Writer>): string {
        return this.mapping.finish();
    }
}
