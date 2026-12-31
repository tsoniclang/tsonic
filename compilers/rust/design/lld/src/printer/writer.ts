/** [lld]
 * Owns: The growing text with its indentation.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import type { List } from "@platform/list";
import type { Authored } from "./files.js";
import { design } from "../../design.js";
import { type borrow, type mut, type uint32 } from "@platform/core";
import type { Block } from "../tree/block.js";
import type { Tree } from "../tree/tree.js";

/** [lld] The blocks inside an expression. printer/statement implements it as Statements, so printer/code does not import the statements. */
export interface BlockPrinter {
    /** [lld] Write the block with its braces. */
    block(out: mut<Writer>, tree: Tree, body: Block): void;
    /** [lld] Write the statements, each on a line of its own, without braces. */
    sequence(out: mut<Writer>, tree: Tree, rows: Block): void;
}

export class Writer {
    /** [lld] The origin that `blocks` names. */
    private readonly printer: borrow<BlockPrinter, printer>;
    authored: List<Authored>;
    lineNumber: uint32;
    /** [lld] The active native Result label while printing the corresponding protected block. */
    forwarding: uint32 | null;
    depth: uint32;
    surface: boolean;
    ownsExecutor: boolean;
    /** [lld] A Finish here breaks out of the eager prefix with its ready delivery. */
    inPrefix: boolean;
    /** [lld] A Finish here breaks out of a body that never waits, with the delivery itself. Set by module for a ready task. */
    inReady: boolean;

    constructor(printer: BlockPrinter) {
        design();
    }

    /** [lld] The printer of the blocks in the text of this writer. It outlives the writer, so the result does not hold the writer: a caller passes the writer to it for a change. */
    blocks(): borrow<BlockPrinter, printer> {
        design();
    }

    /** [lld] Reserve the name of the implicit final parameter. Keep subsequent text in one routine-local fragment. */
    beginExecutor(this: mut<Writer>): void {
        design();
    }

    /** [lld] Supply the executor name only if the body actually used that input. Append its fragment once. */
    endExecutor(this: mut<Writer>): void {
        design();
    }

    /** [lld] Write the name for a native use of the executor, including ownership copies. */
    executorName(this: mut<Writer>): void {
        design();
    }

    /** [lld] Write the incoming executor as a loan. */
    executor(this: mut<Writer>): void {
        design();
    }

    /** [lld] Write the work stack of a step and record its use. */
    steps(this: mut<Writer>): void {
        design();
    }

    /** [lld] Reserve the name of the work stack. Keep the body in one fragment, as beginExecutor does. */
    beginSteps(this: mut<Writer>): void {
        design();
    }

    /** [lld] Write `steps` or `_`, the type, the executor of the stack if the body names it, and the body. */
    endSteps(this: mut<Writer>, type: string): void {
        design();
    }

    text(this: mut<Writer>, part: string): void {
        design();
    }

    line(this: mut<Writer>): void {
        design();
    }

    finish(): string {
        design();
    }
}
