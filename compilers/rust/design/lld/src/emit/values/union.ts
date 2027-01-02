/** [lld]
 * For a declared call returning a bare parameter by shared reference,
 * read the whole returned place. Optional payload loans instead preserve
 * the payload's own address. Use the same decision during delivery.
 * Deliver an open tagged payload using the shared family layout and
 * the member image. The same mapping supplies a view of the whole family.
 * Resolve joined arms before any physical conversion.
 * A narrowed read of a joined local uses the declared owner and its checked arm projection.
 * Use the same associated operations for an injection into a projected union and the later tests of its arms.
 * At a written call use the declared signature for access and the caller's applied result for its arms.
 * Distinct declaration binders can name the same delivered type after substitution.
 * A declared call with a source result loan delivers the same loan of the arms as a callable. Preserve it through saves and return without taking a reference to each reference.
 * Pack a single payload before remapping union alternatives. An owned destination needs its own value from a borrowed payload. Keep a reference when the destination is a loan.
 * For a native optional read, use as_ref on the reference supplied by a checked load.
 * A reference to a whole formal result supplies a place. Only the caller converts that place to an optional view or reads a scalar from it.
 * A shared arm made from an exclusive address requires a shared reborrow before forming the variant. The saved variant must never own the exclusive address.
 * Owns: Rust enum tests and widening.
 * Read the type and loan form of the actual operand. A saved conversion supplies its target directly.
 * Match a noncopyable source by reference for an implicit narrowed result. Copy only surviving arms.
 * Consult the selected Rust local mode when reading a binding. Use as_ref for a plain optional address and copy a bitwise payload without calling Clone.
 * A reference to a temporary option needs its owner until the last use, including the direct as_ref conversion. Materialize the temporary before choosing the conversion.
 * Removing only absence from an identical enum carrier uses its present value directly. A changed loan or an arm copy still needs the selected conversion.
 * Keep an unchanged optional of an unboxed bitwise value intact when its read form also stores the payload by value.
 * Choose the loan mode at the save when present and from the stored view otherwise.
 * Give remapping and narrowing the same pattern word for each source arm.
 * An input supplied by address reads the stored enum place and selects its owned variant spelling. All other union loans retain the view representation.
 * A direct call returning a complete address provides the place of its owned enumeration, with the same tags as a stored owner. Read the actual result before widening or narrowing.
 * Consult the emitted binding form for a lent initializer. Keep its shared address distinct from a view that lends only payloads.
 * When an immediate second remap only renames every possible output tag, compose it with the first. Match the full intermediate variant including optionality. Retain the first source, payload action, borrowing and excluded arms. Never bypass a saved result.
 * Excludes: Visiting operands or recovering a shared decision.
 * A native address of an owned String supplies its text through as_str when forming an optional view.
 * An optional read of a varying parameter keeps the whole payload by reference. At a closed call, turn that reference into the selected scalar copy or string slice after checking failure. Preserve absence.
 */

import { design } from "../../../design.js";
import type { BindingRef } from "@core/bodies/structure";
import type { Source } from "../frame/source.js";
import { type Id } from "@base/identity/id";
import { type mut } from "@platform/core";
import { type TypeId } from "@types/rows/type-rows";
import type { Invocation } from "@program/targets/control/bodies";
import { type Call, type Cast, type TypeTest } from "@core/bodies/expressions";
import { type Use } from "@program/targets/control/events";
import { type Tree } from "../../tree/tree.js";
import { type Expression, VariantPath } from "../../tree/expression.js";
import { type Frame, type ExpressionId } from "../frame/frame.js";
import type { ArmSource } from "./arm.js";
import { Forms } from "../types/typing.js";

/** [lld] Build the selected Rust arm tag for the union representation. */
export function tag(tree: mut<Tree>, forms: Forms, union: TypeId, arm: TypeId, loan: boolean): VariantPath {
    design();
}

/** [lld] Use the native code representation of a selected failure. */
/** [lld] A restored failure owns the bytes of a named code. Keep the selected arm and use to_owned on the str loan. */
export function nativeCode(tree: mut<Tree>, forms: Forms, code: TypeId, value: Id<Expression>): Id<Expression> {
    design();
}

/** [lld] A narrowed read still occupies its declared binding. Project only a named member and keep the original tag for predicates. */
export function readMember(
    frame: mut<Frame>,
    page: Source,
    type: TypeId,
    root: BindingRef,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Use matches! on the selected alternatives without taking ownership of a tested payload.
 * Keep the written test. After excluding a coincident-arm join, name a tagged
 * family's variant using the selected storage and the published arm image. */
export function test(frame: mut<Frame>, page: Source, row: TypeTest<Use>, value: ExpressionId): ExpressionId {
    design();
}
/** [lld] Remap only source members in the cast expression type. A strict narrowing has a diverging remainder. Copy payloads represented by Rust references into owned results at the conversion, without moving through the loan. */
export function widen(
    frame: mut<Frame>,
    page: Source,
    row: Cast<Use>,
    value: ExpressionId,
    consumer: Use,
): ExpressionId | null {
    design();
}

/** [lld] The selected Rust representation of a union place, before any conversion for its consumer. A completed wait delivers its owned result. Built-in reads of cells or storage also give the stored union. In each case deliverUnion supplies any loan of the arms required at the use.
 * A cast that forwards its input unchanged after substitution preserves the input's stored form.
 * Reading through such a cast does not construct a loan enum.
 * An optional result built by acquiring the present payload and moving the fallback
 * stores an owner. A following test can observe it before taking the payload.
 * This does not change its representation into an optional loan.
 */
export function storedView(frame: Frame, page: Source, use: Use): boolean {
    design();
}

/** [lld] For an optional parameter loan, inject the address of the returned payload. Use ordinary union delivery for absence or a complete value. */
export function deliverResult(
    frame: mut<Frame>,
    page: Source,
    input: Use,
    value: ExpressionId,
    target: TypeId,
): ExpressionId {
    design();
}

/** [lld] Construct the receiving union once from the materialized save type and mode, or the original operand if unsaved. */
export function deliverUnion(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    value: ExpressionId,
    wanted: TypeId,
): ExpressionId {
    design();
}

/** [lld] Called by writeCall behind the failure check. The type of the signature and the type of the expression can be
 * different unions, or one arm of the other. */
export function resultUnion(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    type: TypeId,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Convert the stored enum at a cast, save, iteration delivery or handoff. At widening from absence, evaluate nonliteral input once at the source type with a typed wildcard. Supply None at the target type. */
/** [lld] Use as_deref on an optional String owner. Form a borrowed string arm as a slice before packing it. A saved Option must already have the exact payload type even without an expected type at its initializer. Copy str bytes only on conversion to an owned result, including a selected tagged arm. */
export function convertUnion(
    frame: mut<Frame>,
    page: Source,
    source: ArmSource,
    target: TypeId,
    read: boolean,
): ExpressionId {
    design();
}

/** [lld] Use an existing shared address or form the address of the selected owned union. A read save already carries this address. */
export function wholeArgument(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    supplied: ExpressionId,
    type: TypeId,
): ExpressionId {
    design();
}

/** [lld] Take over the conversions that a module uses. The file of the types defines them as methods of their enums. */
export function shareViews(tree: mut<Tree>, part: Tree): void {
    design();
}
