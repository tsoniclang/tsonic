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
    // What was appended since `record`.
    private copied: TextPieces;
    copies: boolean;
    private marked: boolean;
    depth: uint32;
    // Where the text ends. A column counts units of UTF-16.
    row: uint32;
    private column: uint32;

    constructor(home: string) {
        this.marked = false;
        this.pieces = createText();
        this.mapping = new Mapping(home);
        this.copied = createText();
        this.copies = false;
        this.depth = 0;
        this.row = 0;
        this.column = 0;
    }

    private append(this: mut<Writer>, part: string): void {
        appendText(this.pieces, part);
        if (this.copies) {
            appendText(this.copied, part);
        }
    }

    // A text without a line break.
    text(this: mut<Writer>, part: string): void {
        this.append(part);
        this.column += length16(part);
    }

    // What follows comes from the mark with this number, or from none for zero. A text that is repeated has no marks.
    mark(this: mut<Writer>, number: uint32, mark: Mark | null): void {
        if (this.copies && number !== 0) {
            this.marked = true;
        }
        this.mapping.segment(new Spot(this.row, this.column), number, mark);
    }

    // The text from here to `recorded`.
    record(this: mut<Writer>): void {
        this.copied = createText();
        this.marked = false;
        this.copies = true;
    }

    recorded(this: mut<Writer>): string | null {
        this.copies = false;
        if (this.marked) {
            return null;
        }
        return finishText(this.copied);
    }

    // A recorded text with so many line breaks. It ends with one.
    repeat(this: mut<Writer>, text: string, rows: uint32): void {
        this.mark(0, null);
        this.append(text);
        this.row += rows;
        this.column = this.depth * 4;
    }

    line(this: mut<Writer>): void {
        this.append("\n");
        this.row += 1;
        this.column = 0;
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

    finish(): string {
        return finishText(this.pieces);
    }
    paths(): List<string> | null {
        return this.mapping.paths();
    }
    mappings(this: mut<Writer>): string {
        return this.mapping.finish();
    }
}
