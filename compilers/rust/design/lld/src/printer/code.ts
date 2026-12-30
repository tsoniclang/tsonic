/** [lld]
 * Owns: Expressions and functions.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import { type mut } from "@platform/core";
import { type Expression, type Part } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

/** [lld] Emit every Element as a safe Rust index with its saved selector converted to usize.
 * The language check was selected before printing. Never synthesize an unchecked access. */
export function expression(out: mut<Writer>, tree: Tree, id: Id<Expression>): void {
    design();
}
/** [lld] Render one expression at its propagation boundary. Group prefix loads only under a postfix operation. */
export function printExpression(out: mut<Writer>, tree: Tree, id: Id<Expression>, propagate: boolean): void {
    design();
}
/** [lld] A field of a value that only some ways have assembled, without the outer parentheses. An argument has its own. */
export function assembledPart(out: mut<Writer>, tree: Tree, row: Part): void {
    design();
}
