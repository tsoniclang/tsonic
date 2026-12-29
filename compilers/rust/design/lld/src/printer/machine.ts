/** [lld]
 * Owns: Print the closed operations of part 10 with the expression printer.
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

type PrintBlock = (out: mut<Writer>, tree: Tree, rows: Block) => void;

export class MachinePrinter {
    constructor(expression: owned<Print>, block: owned<PrintBlock>) {
        design();
    }

    instruction(out: mut<Writer>, tree: Tree, row: Instruction, propagate: boolean): void {
        design();
    }

    atomic(out: mut<Writer>, tree: Tree, row: AtomicMethod): void {
        design();
    }
}
