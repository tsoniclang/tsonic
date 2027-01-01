/** [lld]
 * Omit the declaration of a separate constructor field with no storage demand.
 * Print one present home as a borrowed Some pattern and multiple homes as an ordered tuple of borrowed patterns. Leave the unrefined branch outside their scope.
 * Print every sequence advance variant through the same import owner.
 * Owns: Rust statements and typed transfers to enclosing labels.
 * Print one gap between surviving statements when requested, before leading comments. Keep trailing comments after the last output of their source statement.
 * At an unannotated boundary the sole test immediately after a generated live sample reads the flag itself. Keep all flag writes.
 * Absorb a range initializer only without losing a note at either boundary. Save and restore the current range identity across nested loops.
 * A terminating guard introduces its payload in the surrounding block. A normal match introduces it only in the selected arm.
 * Print a single unannotated group inside the enclosing braces. Chain a sole alternative branch when it prints a native if.
 * Print the loop body in the surrounding loop unless the body ends a value before the step or a label targets its end. Keep statement notes at both boundaries.
 * Send two complementary payload patterns to a single statement match.
 * At a routine tail let an adjacent propagated unit call return its own result if no annotation, action or comment would be lost.
 * Use the same ordered let chain as a value choice. Preserve the one terminating block of a guard.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";
import type { Block } from "../tree/block.js";
import { type Statement } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { BlockPrinter, Writer } from "./writer.js";

/** [lld] The blocks that an expression contains, for printer/code. Each method calls the function with its name. */
export class Statements implements BlockPrinter {
    constructor() {
        design();
    }
    /** [lld] Call block. */
    block(out: mut<Writer>, tree: Tree, body: Block): void {
        design();
    }
    /** [lld] Call sequence. */
    sequence(out: mut<Writer>, tree: Tree, rows: Block): void {
        design();
    }
}

/** [lld] Print an outer routine block. An ordinary unit routine needs no trailing empty return. */
/** [lld] Only a routine can consume a final return as a tail value. Nested scopes retain their original transfer. */
export function routineBlock(out: mut<Writer>, tree: Tree, body: Block, unit: boolean): void {
    design();
}

export function block(out: mut<Writer>, tree: Tree, body: Block): void {
    design();
}

export function statement(out: mut<Writer>, tree: Tree, row: Statement): void {
    design();
}

export function sequence(out: mut<Writer>, tree: Tree, rows: Block): void {
    design();
}
