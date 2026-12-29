import { appendText, createText, finishText, type TextPieces } from "@platform/unicode";
import { move, type mut, type uint32 } from "@platform/core";

// Text only grows. Nothing is read back or indented a second time.
export class Writer {
    private pieces: TextPieces;
    depth: uint32;
    surface: boolean;
    direct: boolean;
    report: boolean;
    access: boolean;
    private grouped: boolean;
    driver: boolean;

    constructor() {
        this.pieces = createText();
        this.surface = false;
        this.direct = false;
        this.report = false;
        this.access = false;
        this.grouped = false;
        this.driver = false;
        this.depth = 0;
    }

    // An inner statement owns its own attribute. Nothing about the
    // following text or the next statement depends on this mark.
    statement(): Writer {
        let part = new Writer();
        part.depth = this.depth;
        part.surface = this.surface;
        part.direct = this.direct;
        part.report = this.report;
        part.access = this.access;
        part.driver = this.driver;
        return move(part);
    }

    openGroup(this: mut<Writer>): void {
        this.access = true;
        this.grouped = true;
    }

    appendStatement(this: mut<Writer>, part: Writer, declaration: boolean): void {
        if (part.grouped) {
            this.text(declaration ? "#[allow(unused_parens)] " : "#[allow(unused_parens)] { ");
        }
        this.text(part.finish());
        if (part.grouped && !declaration) {
            this.text(" }");
        }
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

    finish(): string {
        return finishText(this.pieces);
    }
}
