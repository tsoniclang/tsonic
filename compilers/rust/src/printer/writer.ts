import { createList, type List } from "@platform/list";
import type { Authored } from "./files.js";
import { appendText, createText, finishText, type TextPieces } from "@platform/unicode";
import { type borrow, type ImplicitlyCopyable, type mut, type origins, type uint32 } from "@platform/core";
import type { Block } from "../tree/block.js";
import type { Tree } from "../tree/tree.js";

// The blocks inside an expression. The printer of the statements implements it, so the expressions do not import it.
export interface BlockPrinter {
    block(out: mut<Writer>, tree: Tree, body: Block): void;
    sequence(out: mut<Writer>, tree: Tree, rows: Block): void;
}

// The block printer as a value. A copy of it does not hold the writer, which the printer changes.
export class NestedBlocks implements ImplicitlyCopyable {
    private readonly printer: borrow<BlockPrinter, printer>;

    constructor(printer: BlockPrinter) {
        this.printer = printer;
    }

    block(out: mut<Writer>, tree: Tree, body: Block): void {
        this.printer.block(out, tree, body);
    }

    sequence(out: mut<Writer>, tree: Tree, rows: Block): void {
        this.printer.sequence(out, tree, rows);
    }
}

// Text only grows. Nothing is read back or indented a second time.
export class Writer {
    readonly blocks: origins<NestedBlocks, blocks>;
    private pieces: TextPieces;
    private suffix: TextPieces | null;
    private usesExecutor: boolean;
    private usesSteps: boolean;
    authored: List<Authored>;
    lineNumber: uint32;
    depth: uint32;
    surface: boolean;
    callerName: string;
    ownsExecutor: boolean;
    inPrefix: boolean;
    // The body of a ready task ends in its label with the delivery itself.
    inReady: boolean;
    forwarding: uint32 | null;

    constructor(blocks: NestedBlocks) {
        this.blocks = blocks;
        this.pieces = createText();
        this.suffix = null;
        this.usesExecutor = false;
        this.usesSteps = false;
        this.authored = createList<Authored>();
        this.lineNumber = 1;
        this.surface = false;
        this.callerName = "executor";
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
        const name = this.callerName;
        this.text(name);
    }

    beginExecutor(this: mut<Writer>): void {
        this.suffix = createText();
        this.usesExecutor = false;
    }

    endExecutor(this: mut<Writer>): void {
        if (this.suffix !== null) {
            const body = finishText(this.suffix);
            this.suffix = null;
            appendText(this.pieces, this.usesExecutor ? this.callerName : "_");
            appendText(this.pieces, body);
        }
    }

    // The work stack of a step. Its executor travels with it.
    steps(this: mut<Writer>): void {
        this.usesSteps = true;
        this.text("steps");
    }

    beginSteps(this: mut<Writer>): void {
        this.beginExecutor();
        this.usesSteps = false;
    }

    // The type of the stack stands between its name and the body, so the names are known before both are written.
    endSteps(this: mut<Writer>, type: string): void {
        if (this.suffix !== null) {
            const body = finishText(this.suffix);
            this.suffix = null;
            appendText(this.pieces, this.usesSteps || this.usesExecutor ? "steps" : "_");
            appendText(this.pieces, type);
            if (this.usesExecutor) {
                appendText(this.pieces, " let executor = steps.executor();");
            }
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
