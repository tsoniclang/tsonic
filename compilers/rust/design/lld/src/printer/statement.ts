/** [lld]
 * Owns: Rust statements and typed transfers to enclosing labels.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";
import type { Block } from "../tree/block.js";
import { type Statement } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

/** [lld] Print an outer routine block. An ordinary unit routine needs no trailing empty return. */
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
