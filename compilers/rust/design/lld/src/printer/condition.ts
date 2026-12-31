/** [lld]
 * Owns: Native conditions and choices resulting in an expression.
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
