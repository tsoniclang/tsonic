/** [lld]
 * A relocated literal reports the same type as its selected constant, including the
 * default floating operand of an explicit integer conversion.
 * Owns: Close each retained expression and its child uses at the recorded occurrence
 * Excludes: Operator search, choosing a witness twice, syntax lookup or inferring a construct from instructions
 *
 * Traverse the reserved expression positions, never recurse down a long projection or arithmetic spine.
 * Follow the direct links to substitution's results. An erased decision leaves its required evaluations
 * in their original order and the selected value once. Never hoist an effect out of an argument, short
 * circuit, loop iteration or suspended expression. A skipped child contributes no use, phase or demand.
 * Map Read.acquire, Projection.acquire and Coalesce.acquire with their
 * retained occurrence. Only the present arm owns the last of these.
 * On a retained choice relocate each ArmInstalls point with its own
 * write, preserving predicate order and absence. A folded choice has
 * only its selected result. Never retain a skipped installation.
 * For each retained test with a computation, take its alternatives from the output
 * operation during compaction and substitution. A resolved claim disappears from
 * the structural expression as soon as the proof operation becomes a tag test.
 * Keep the operation's exact phase through substitution and compaction.
 * Relocate FunctionValue.complete independently of the capture count.
 * A literal keeps its materialization point exactly when the write
 * survives, including a write selected in place of an invocation.
 * Relocate Call.bounds independently of handoff and invoke. Preserve
 * Scalar.compute for direct operations. An open calculation closed to
 * arithmetic or a cast keeps the computation on its operand take.
 * A compound assignment saves the left input first and computes on
 * the take of the right input. When
 * an invocation becomes arithmetic, its former invoke names compute.
 * The earlier handoff of the arguments remains distinct.
 */

import type { BodyRows } from "../core/bodies/body.js";
import type { Call, Construct, ExpressionKind, Projection } from "../core/bodies/expressions.js";
import type { Child, ExpressionRow, OpenQuotation, OpenScalar, Pause } from "../core/bodies/links.js";
import type { ExpressionRef } from "../core/bodies/structure.js";
import type { Target } from "../core/operations/call.js";
import { design } from "../design.js";
import type { List } from "../platform/list.js";
import type { Occurrences } from "./occurrences.js";

/**
 * [lld] Fill each selected row with its own site and type. A folded conditional, short circuit or coalescing
 * expression supplies only the selected result with the parent's actual take. A retained present
 * extraction projects ArmValue of the result type from its one operand. Keep its acquisition on
 * the projection so the typed result supplies its own save and the base keeps its own type.
 * For a nonempty surviving
 * effect list keep Prefix at the original argument or child position. Preserve each use and its failure,
 * support and end before the next. Run the result only after all effects complete normally. Forward a bare
 * result when no effects remain. Remap existing prefixes on repeated selection. Preserve dynamic alternatives
 * and the decisive value. Rebuild starts and waits at their exact child positions with remapped pause points.
 * Relocate Start with its original child and background mode. Substitution of the linked Background
 * decides whether responsibility transfers. Emit only retained starts during compaction.
 */
export function expressions(ids: Occurrences, rows: BodyRows): List<ExpressionRow> {
    design();
}

/**
 * [lld] Use Relocation.type and constant, and the actual closure, instance or external map for function
 * values. Keep module roots distinct from local bindings. Preserve capture order. Close a type test with the
 * normalized arm list chosen for its own test, including collapsed unions and shapes. Map numeric conversions
 * and deliveries. When an identity conversion became a transfer, keep that transfer without a conversion effect.
 * When substitution turns an arm projection into a view of the same type or
 * of several arms, the resulting Cast takes its base at the projection's
 * acquisition if present. A place-only view retains the original base take.
 * Keep the base expression, mode and decision in either case.
 * Preserve an operand-free Fill. Its row type supplies both element type and extent.
 * A private OpenQuotation maps by Relocation.quotation just as the Quoted proof does. Tidy keeps that
 * position and coverage bars a quotation from publication. Neither row issues a second query.
 * A trimming pass alone may retain OpenScalar. A closed substitution must choose its exact operation.
 */
function expression(
    ids: Occurrences,
    rows: BodyRows,
    id: ExpressionRef,
): ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation {
    design();
}

/**
 * [lld] Keep the base, through-loan access, chosen field and arm view consistent with the normalized place.
 * Use SharedFields.field after translating member types and the parent. Keep Field or the exact SharedField
 * alternatives, never one representative position. A collapsed payload has no physical arm selection.
 * Preserve the selector, its mode and the exact bounds point for an element. A multi-arm read's added
 * conversion belongs to this use after the storage observation.
 */
function projection(ids: Occurrences, value: Projection<Child>): Projection<Child> {
    design();
}

/**
 * [lld] Read the one result linked to invoke. A surviving call takes its actual closed target, including
 * machine orders, witnesses, clone hooks and the renumbered callee of an indirect call. Preserve the callee,
 * receiver, ordered inputs (including a gathered rest or spread view), handoff and invocation separately.
 * For an operator closed to arithmetic or text, reuse the prepared operands in order with the selected domain.
 * For a representation copy keep the actual source use. For an evaluated fragment emit its supplied literal
 * or module read. Remove obsolete call phases together with any dropped target or inputs.
 */
function invocation(
    ids: Occurrences,
    rows: BodyRows,
    value: Call<Child, Target>,
): ExpressionKind<Child, Target, Pause> {
    design();
}

/**
 * [lld] Keep the receiver and each part in installation order, including every generated clone field.
 * AppendRange keeps its remaining count and whole-list decision in both passes. Relocate the one source
 * and install without adding a range adapter. FieldGroup keeps one evaluation, binding and ordered field uses,
 * even for an empty group. Remap every binding in FieldGroup.parts in unpack order, including those used
 * only by cleanup. Remap each install and the single completion, never the layout order as a schedule.
 */
function construction(ids: Occurrences, value: Construct<Child>): Construct<Child> {
    design();
}
