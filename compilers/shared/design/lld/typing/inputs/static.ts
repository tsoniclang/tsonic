/** [lld]
 * On resolving an annotation, check its resumed applications in this trial with
 * the ordinary signature relation before exposing the type or committing a proof.
 * A refused declaration or unresolved input does not cause another
 * constant failure. An independently incompatible written domain
 * still fails with KIND03 at the input, related to its binder.
 * Owns: Read an ordinary, constructor or static argument in the current context
 * Excludes: Evaluating a fragment
 * Recognize a type-position application only when the requested argument is static. Select an
 * ordinary function with no value inputs, through the same generic and overload rules. Register its
 * selected declaration, actuals and exact return domain. Treat a bound name used in a body as an
 * immutable typed value.
 * For a where site the function head and remaining nodes form one call.
 * Check each written input against the selected read parameter using
 * ordinary overload trials, generic inference, literal ranking and fits.
 * Do not fill omitted arguments. Require a boolean result. A static input
 * denotes its value. A type input denotes an ast query whose result type
 * is the visible TypeAst. Preserve each query subject and its position.
 * Use the normal checked call term. Do not parse a synthesized expression
 * or reinterpret a zero-argument size application as this form.
 */

import { design } from "../../design.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRange } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { type ExpressionId } from "../rows/expressions.js";
import type { LocalId } from "../rows/locals.js";
import type { Context } from "../context/context.js";

// [lld] The first explicit input in either a type application or a call's argument list.
export function argumentStart(syntax: Syntax, list: NodeId): uint32 {
    design();
}

export function decisive(types: Types, type: TypeId): boolean {
    design();
}

export function refuseLocal(context: mut<Context>, rows: mut<TypedRows>, node: NodeId): void {
    design();
}

/** [lld] Fit a written literal to the expected scalar domain before forming a predicate input. */
export function checkLiteral(
    context: mut<Context>,
    node: NodeId,
    expected: TypeId | null,
    reports: mut<Reports>,
): TypeId | null {
    design();
}

// [lld] Register a demand at its use, including a direct read of an
// [lld] associated constant. The evaluation driver owns sharing the answer.
export function demand(context: mut<Context>, node: NodeId, term: TypeId, marker: NodeId | null): void {
    design();
}

// [lld] Project an associated read under its application before lookup.
// [lld] An unresolved scalar read demands the same term in argument and value
// [lld] positions. Compound initializers use ordinary required expressions.
export function associated(context: mut<Context>, node: NodeId, term: TypeId, reports: mut<Reports>): TypeId | null {
    design();
}

// [lld] Construct the exact term of checked, ordered operands. Follow
// [lld] immutable local definitions without evaluating a running expression.
// [lld] Follow the existing initializer links in Known through aliases,
// [lld] moves, checked requests and selected record fields. Preserve field
// [lld] names, branch order and source conversions. The caller retains the
// [lld] complete expression for evaluation, effects and diagnostics.
export function checkedTerm(context: mut<Context>, rows: TypedRows, root: ExpressionId): TypeId | null {
    design();
}

export function recall(context: Context, rows: mut<TypedRows>, node: NodeId, id: ExpressionId): void {
    design();
}

export function remember(
    context: mut<Context>,
    rows: mut<TypedRows>,
    local: LocalId,
    node: NodeId,
    id: ExpressionId,
): void {
    design();
}

export function present(context: Context, operand: NodeId, reports: mut<Reports>): boolean {
    design();
}

export function staticGrades(context: Context, list: NodeId, actuals: TypeRange, grades: mut<Uint32Vector>): void {
    design();
}

export function resolve(context: mut<Context>, site: NodeId, reports: mut<Reports>): boolean {
    design();
}

// [lld] Resolve a use of a written type after supplying its static
// [lld] arguments. Project the current application and reduce equations
// [lld] under the use's own scope. Never overwrite a declaration with
// [lld] an answer learned on one edge or in a candidate.
export function resolvedType(context: mut<Context>, site: NodeId, reports: mut<Reports>): TypeId | null {
    design();
}

export function writtenType(
    context: mut<Context>,
    site: NodeId,
    binder: NodeId,
    domain: TypeId | null,
    reports: mut<Reports>,
): TypeId | null {
    design();
}
