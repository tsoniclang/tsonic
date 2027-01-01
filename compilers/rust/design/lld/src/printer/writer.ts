/** [lld]
 * Owns: The growing text with its indentation.
 * Preserve the continuation indentation of expanded groups across explicit lines.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { Parts } from "./modules/imports.js";
import { design } from "../../design.js";
import { type ImplicitlyCopyable, type mut, type origins, type owned, type uint32 } from "@platform/core";
import type { Block } from "../tree/block.js";
import type { Tree } from "../tree/tree.js";

/** [lld] The blocks inside an expression. printer/statement implements it as Statements, so printer/code does not import the statements. */
export interface BlockPrinter {
    /** [lld] Write the block with its braces. */
    block(out: mut<Writer>, tree: Tree, body: Block): void;
    /** [lld] Write the statements, each on a line of its own, without braces. */
    sequence(out: mut<Writer>, tree: Tree, rows: Block): void;
}

/** [lld] The block printer as a value of one reference. A copy of it does not hold the writer in which it stands, so the
 * writer can be passed to it for a change. */
export class NestedBlocks implements ImplicitlyCopyable {
    constructor(printer: BlockPrinter) {
        design();
    }

    /** [lld] Write the block with its braces. */
    block(out: mut<Writer>, tree: Tree, body: Block): void {
        design();
    }

    /** [lld] Write the statements, each on a line of its own, without braces. */
    sequence(out: mut<Writer>, tree: Tree, rows: Block): void {
        design();
    }
}

export class Writer {
    parts: Parts;
    /** [lld] Innermost emitted range whose local step transfer prints as continue. */
    range: uint32 | null;
    /** [lld] A nested module has no implicit access to imports of its parent. */
    qualified: boolean;
    /** [lld] The printer of the blocks in the text of this writer. An expression copies it and passes the writer to it for a change. */
    readonly blocks: origins<NestedBlocks, blocks>;
    lineNumber: uint32;
    /** [lld] The active native Result label while printing the corresponding protected block. */
    forwarding: uint32 | null;
    depth: uint32;
    surface: boolean;
    callerName: string;
    ownsExecutor: boolean;
    /** [lld] A Finish here breaks out of the eager prefix with its ready delivery. */
    inPrefix: boolean;
    /** [lld] A Finish here breaks out of a body that never waits, with the delivery itself. Set by module for a ready task. */
    inReady: boolean;

    constructor(blocks: NestedBlocks) {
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

    /** [lld] Reserve the stack name and executor binding around the typed work signature. Resolve its queue through the current module imports. */
    beginSteps(this: mut<Writer>, queue: string, executor: string | null): void {
        design();
    }

    /** [lld] Fill the two reserved positions only when the body uses the corresponding name. */
    endSteps(this: mut<Writer>): void {
        design();
    }

    /** [lld] Keep the item path distinct from surrounding punctuation. */
    path(this: mut<Writer>, path: string): void {
        design();
    }

    /** [lld] Reserve a spelling used by a declaration or binding. */
    bind(this: mut<Writer>, name: string): void {
        design();
    }

    text(this: mut<Writer>, part: string): void {
        design();
    }

    /** [lld] Finish the current line without indenting the next one. */
    newline(this: mut<Writer>): void {
        design();
    }

    line(this: mut<Writer>): void {
        design();
    }

    /** [lld] Transfer the import parts to the final writer, leaving a fresh empty collection in their place. */
    release(this: owned<Writer>): Parts {
        design();
    }

    finish(this: mut<Writer>): string {
        design();
    }
}
