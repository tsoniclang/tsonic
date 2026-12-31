import type { Block } from "../tree/block.js";
import type { Branch } from "../tree/statement.js";
/** [lld]
 * Owns: Native conditions and choices resulting in an expression.
 * Distinguish an unannotated single group or alternative from a block with its own comments, work or terminating guard.
 * Excludes: Deciding which operand runs or resolving source narrowing.
 */
import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import type { mut } from "@platform/core";
import type { Expression, IfValue } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

type Print = (out: mut<Writer>, tree: Tree, id: Id<Expression>, propagate: boolean) => void;

/** [lld] Print the selected alternatives once. The test keeps its own failure behavior and both value arms inherit the consumer's propagation. For a coalescing choice, expose a present value only inside the successful pattern. */
export function conditional(out: mut<Writer>, tree: Tree, row: IfValue, propagate: boolean, render: Print): void {
    design();
}

/** [lld] Preserve the lifetime of every nested declaration. Only unwrap when the group fills the entire enclosing block. */
export function singleGroup(tree: Tree, body: Block): Block | null {
    design();
}

/** [lld] Print else if only for a sole branch with no separate comment and no let-else, label or constant block. */
export function alternative(tree: Tree, body: Block): Branch | null {
    design();
}
