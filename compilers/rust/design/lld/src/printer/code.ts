/** [lld]
 * Owns: Expressions and functions.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import { type mut } from "@platform/core";
import { type Expression } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

export function expression(out: mut<Writer>, tree: Tree, id: Id<Expression>): void {
    design();
}
export function printExpression(out: mut<Writer>, tree: Tree, id: Id<Expression>, propagate: boolean): void {
    design();
}
export function plain(out: mut<Writer>, tree: Tree, id: Id<Expression>, propagate: boolean): void {
    design();
}
