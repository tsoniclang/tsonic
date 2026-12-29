/** [lld]
 * Owns: Rust statements and typed transfers to enclosing labels.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";
import type { Block } from "../tree/block.js";
import type { JoinBlock, JoinExit, Statement } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

export function block(out: mut<Writer>, tree: Tree, body: Block): void {
    design();
}

export function statement(out: mut<Writer>, tree: Tree, row: Statement): void {
    design();
}

export function sequence(out: mut<Writer>, tree: Tree, rows: Block): void {
    design();
}

/** [lld] Print a labelled value block or break using the preassigned Rust label and optional native value. */
export function join(out: mut<Writer>, tree: Tree, row: JoinBlock | JoinExit): void {
    design();
}
