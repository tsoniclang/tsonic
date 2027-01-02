/** [lld]
 * An independent or consuming closure carries the same explicit item arguments as a direct call.
 * Use the same fully qualified associated path for a function value and its direct call.
 * Print a computed constant by the fully qualified trait path so two independent evaluations can both define VALUE.
 * For a qualified static operation emit its path and all arguments in order. Only ordinary method syntax consumes input zero as the receiver.
 * Parenthesize the operand of a borrow at unary precedence, just as for dereferencing.
 * A full text slice borrows the entire subject for a match. Parenthesize it before selecting the range.
 * Use the width of the argument list as well as the available columns to decide whether a call fits.
 * Initialize an identity marker only for the storage layout which declares it.
 * Use the same receiver precedence and safe automatic reborrow for a selected trait method as for an inherent method.
 * A conditional printed as a method predicate has postfix precedence. Group actual matches as before.
 * Use native prefix precedence for logical negation. Delimit conjunctions within a disjunction. Equally lazy disjunctions need no inner parentheses. A comparison with a typed peer fixes the integer literal type on either side.
 * Pass an existing read loan directly for the address of its safely dereferenced payload.
 * Call the selected inherent method on its first operand. Rust supplies the reborrow and dereferences a direct reference field in method position. Keep qualified paths for consuming trait collisions with a borrowed receiver, and for jointly unpacked receivers.
 * Owns: Expressions and functions. Use instructionCast for the precedence of native instructions.
 * Bind a job mutably only for a direct call through an exclusive receiver.
 * Mixed environments hand off their independent closure by value. A boxed
 * job and a worker use the same receiver and failure facts. A scoped worker consumes the
 * supplied value through Job::consuming. Use the release argument only on refusal.
 * A direct scoped job borrows its environment for the call and ends it on both outcomes.
 * Print explicit type arguments between the name and the call.
 * Print each selected arm operation in the destination constructor, without an intermediate binding.
 * Mark the arguments of calls, vector elements and remap arms as nested groups. Delimiters and the comma of a singleton tuple stay with the enclosing expression.
 * Use field separators as optional breaks in a record literal. Keep the identity byte first.
 * A native error marked for conversion uses ? on propagation or map_err before any local failure action.
 * Write qualified owner arguments before the method name. Print the selected arguments on a marked record path and the marker after the source initializers.
 * Use method syntax for concrete clone receivers selected by the emitter. Allow integer literals to take their type from fixed runtime parameters.
 * Excludes: Choosing ownership, control flow or evaluation order.
 * Use the direct call result convention to print propagation, a verified total unwrap or a plain value.
 * Write Self for a qualified call on the current implementation. A different qualified owner uses its selected path and actuals.
 */

import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import { type mut } from "@platform/core";
import { type Expression, type Part } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

/** [lld] Emit every Element as a safe Rust index with its saved selector converted to usize.
 * Indent the contents of a tail block at its actual expression depth. The language check was selected before printing. Never synthesize an unchecked access. */
export function expression(out: mut<Writer>, tree: Tree, id: Id<Expression>): void {
    design();
}
/** [lld] Render one expression at its propagation boundary. Group prefix loads only under a postfix operation. */
export function printExpression(out: mut<Writer>, tree: Tree, id: Id<Expression>, propagate: boolean): void {
    design();
}
