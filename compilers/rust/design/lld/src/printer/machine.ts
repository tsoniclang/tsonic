/** [lld]
 * Write open atomic instruction calls through the native element trait, keeping operands in source order, both orders and the observed result.
 * A literal failure uses the quoted static slice directly. A computed message transfers the String to the failure.
 * An atomic character needs no parentheses inside a cast. Retain grouping for compound operands.
 * Owns: Print the closed operations of part 10 with the expression printer.
 * Group the entire scalar code cast so it remains an operand of comparison and shift operators.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type owned, type mut } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { Block } from "../tree/block.js";
import type { Writer } from "./writer.js";
import { AtomicMethod, type Instruction, type Expression } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";

type Print = (out: mut<Writer>, tree: Tree, id: Id<Expression>) => void;

export function instructionCast(row: Instruction): boolean {
    design();
}

export class MachinePrinter {
    constructor(expression: owned<Print>) {
        design();
    }

    instruction(out: mut<Writer>, tree: Tree, row: Instruction, propagate: boolean): void {
        design();
    }

    atomic(out: mut<Writer>, tree: Tree, row: AtomicMethod): void {
        design();
    }
}
