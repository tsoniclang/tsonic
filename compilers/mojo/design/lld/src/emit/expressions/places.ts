/** [lld] A guarded callback with one fill can name a read origin at entry if every supplier is known there. Use the same origin in the declared container and at the transfer. Retain the late initialization and conditional cleanup in either case. * At the first fill of a step-local Keep use the frame fields in the binding's read support. A local can be writable without being assigned another owner. Refills and fields of the frame itself are separate.
 */
/** [lld] Start a guarded local with Keep(value) only at its initialized declaration, in an ordinary non-suspending scope without a catch, earlier reservation or later store. Its selected storage, takes and release plan are unchanged. */
/** [lld] Base inference on whether the local is assigned again. A local initialized once may infer its type even if it permits mutation. An absent initial value still needs its optional type. */
/** [lld] An absent argument that no assignment can replace has no live loans. Declare it with static read and empty change positions. */
/** [lld] Infer a local slice directly from the view, even though its elements are writable. Only reassignment of the span can change its origin. */
/** [lld] Infer the origin of a local mutable span from the slice that initialized it. */
/** [lld] An initialized borrowed optional retains the inferred payload type. */
/** [lld] Let the actual loan determine the origin parameters of an initialized read view. */
/** [lld] Infer the type of initialized owned class locals with loan parameters from their initializer. Preserve explicit types for uninitialized storage. */
/** [lld] Copy a projected value with the same native operation as other reads, including a span whose bytes must become owned. */
/** [lld] A local read of concrete text uses the same typed descriptor as a field or return. Reserve references to original places for pointer loans. */
/** [lld] Only an owning observation of a span materializes the bytes. A local read save holds the descriptor, with no pointer to a temporary string and no repeated projection. */
/** [lld] A widened text read passes on a span. A read of a text arm tests its presence and uses the span directly. */
/** [lld] Use the final native representatives for stored and interface loans. An input kept by one member preserves the same backing and calling convention for the whole family. */
/** [lld] Make an owned String from a text span where the program takes ownership. Copy a native String with its own copy method. */
/** [lld] Reuse an unchanged place directly if it already supplies the whole union. If a whole union is required and the place supplies a copied arm, construct the owner from that selected copy. Do not construct a read view first. */
/** [lld] A generated loan of a plain local or receiver uses that native place directly. The selected binding still records its representation and its lifetime. Preserve every source declaration. Select projections, subscripts and calls once with a reference because their address may depend on earlier evaluation. */
/** [lld] Classify a direct whole result as a place, even when its signature specifies a read. A view still carries an arm. */
/** [lld] A whole read uses the tag and fields of the original union. Preserve exact saved and declared references when shared and the selected storage allow. */
/** [lld] Use the declaring accessor for a location rooted at a kept constant before selecting fields. */
/** [lld] A cleanup or later store follows nested split field homes in order, beginning at the source binding. A refill writes its own field variable. */
/** [lld] The source proof that a local may be lent does not extend the lifetime of a native field across an unpack. Retain the selected value for a local initialized from a record still due to split. A field already in its own home may be lent normally. */
/** [lld] Keep a proven local initialized by Lend or implicit copy as a reference to its stable place. Record a read carrier for a union independently of the declared value mode. Resolve subsequent reads and projections from that same binding. */
/** [lld] A read join has a loan carrier even when no single place describes the result. Supply its payload once at owned observation. Before later operand effects, preserve the address of a standing read exactly as for a mutable place. An owned expression still requires its value. */
/** [lld] Decide whether the binding can be a reference before requesting a pointer-producing helper. An operand bound directly has no pointer conversion or import. */
/** [lld] A selected declaration loan may name the same native place when both representations agree. Share the ordinary reference declaration path and retain the selected copy if the source is a computed value or a loan view. */
/** [lld] An implicitly copied union returned on loan stays a read until a consuming observation copies it. The transfer of the result does not take the source of the loan. */
/** [lld] Reuse the existing temporary on a same-type owning save when a scalar value or the result of an explicit transfer has no independent storage or cleanup obligation. Bind the saved reference to the existing home and preserve all events. */
/** [lld]
 * For each read of a mutable scalar, inspect the enclosing loop boundaries for the shared proof of this exact private induction binding. It stays fixed for the iteration. Never infer a proof for other mutable storage.
 * An arithmetic expression of stable scalar reads and literals needs no second home when the native operation is a binary expression and its result has no storage obligations.
 * Owns: Prepared Mojo lvalues and observations.
 * Read an owned copy through the representation of the observed place.
 * Excludes: Creating earlier mutable loans or recovering locations from matching expressions.
 */

import type { IdList } from "@base/identity/list";
import type { List } from "@platform/list";
import type { Expression } from "../../tree/expression.js";
import { design } from "../../../design.js";
import type { Compare, Call } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import type { ClosureId } from "@core/storage/key";
import type { uint32, mut } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { Location, Use } from "@program/targets/control/events";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";

/** [lld] Address the evaluated root and path with their original saved selectors. The first Deref of a binding is represented by its exposed local. Later dereferences open the stored pointer at the selected member. Do not fetch contents or activate a later right. */
export function selectPlace(reading: Reading, frame: mut<Frame>, place: Location, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] At observe choose a copy, move, loan or pure selection. Keep backing and reborrow permission even when the native expression is short. A CopyValue from a read parameter of sum type copies the payload through copiedArm. Copying a pointer-bearing read carrier would retain the wrong representation. Take a guarded occupant through Frame.kept including an enclosing Keep. Only an actual Lend may request packedLoan at the proved final offset. SelectOnly retains the original root and offset. By-value operations use the logical packed load. */
export function observe(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Copy the selected payload from a lent union. Materialize a native String from a compile-time text reference at an owned read. Other inputs use their native value copy. */
export function copiedRead(
    reading: Reading,
    frame: mut<Frame>,
    type: TypeId,
    value: ExpressionId,
    lent: boolean,
): ExpressionId {
    design();
}

/** [lld] Install the observed result once in its preselected home before any following child that can invalidate it. Store with heldAs and holding using the destination mode. Return the exposed native place, including when a guarded slot supplies the pointer. A whole loan is never wrapped in lend or subscripted. Fill an enclosing Keep in place without another declaration. Declare a local conditional container outside branch guards. Keep every fill and replacement in the selected arm. For a local initialized loan pointer use an inferred variable so Mojo tracks the initializer origin through projections and last use. A cell, conditional home, field or function signature supplies its own checked carrier type at the store or return. For a declared binding in a suspendable body reserve its lexical storage before the first write. A field, alias or existing reservation already has a home. Keep synthetic temporaries at the operation unless a selected guard or backing requires a wider home. */
export function save(reading: Reading, frame: mut<Frame>, id: BindingRef, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] A fixed single-fill Keep of an owned temporary uses the origin proven by the called constructor or function when its result has the same type. Put a value into the variable of a binding: a constant alias, a filled Keep, a field of the frame, an enclosing native variable or a new native name. A loan that stays a place becomes a native reference (`ref name = place`), because Mojo keeps a value alive as long as a named pointer to it can meet a loan without an origin. The caller that needs to read the variable uses `save`. */
export function lendInitial(
    reading: Reading,
    frame: mut<Frame>,
    id: BindingRef,
    use: Use,
    value: ExpressionId,
): boolean {
    design();
}

/** [lld] Declare a local with its value. A step-local Keep with a single fill can name the backing fields of its suspension frame in its declaration. Use the same origin at the fill. A loan whose place stays is a native reference, also a text. An empty optional record filled later uses the input suppliers in its selected storage, when all are known before the declaration. A span stays a span. See part 3. */
export function settle(reading: Reading, frame: mut<Frame>, id: BindingRef, value: ExpressionId): void {
    design();
}

/** [lld] Address the typed location from its selected root and projections. */
export function location(reading: Reading, frame: mut<Frame>, place: Location): ExpressionId {
    design();
}

/** [lld] Native representation before observing a use. Bindings, fields and call results follow their declared content. Casts and joins follow the selected input mode. Reading an owned place does not change its representation. */
/** [lld] Recognize direct union read results independently of whether their representation is a pointer or a view. */
export function borrowedUnionCall(reading: Reading, use: Use): boolean {
    design();
}
export function readCarrier(reading: Reading, frame: Frame, use: Use): boolean {
    design();
}

/** [lld] A constant with a place of its own that a call reads as a union. The observation makes the loan of the union directly from that place, binds the operand to it and marks it in Frame.views. An owned union would copy the constant, and nobody would release it. */
export function lentConstant(reading: Reading, frame: Frame, use: Use, id: BindingRef): boolean {
    design();
}

/** [lld] Reserve each owned local in Use.support whose backing has no earlier native home. When the borrowed result is a union that carries pointers into the selected owners, use reserveHome to initialize an empty home before the choice. Fill only on the selected path. For a direct loan of an unguarded synchronous local outside a handler without an explicit end, declare the native variable before the choice and assign it in the selected arm. Otherwise use reserveHome. Keep the loan valid through the shared handoff. Never compute support by scanning either branch. */
export function reserveBackings(reading: Reading, frame: mut<Frame>, use: Use | null): void {
    design();
}

/** [lld] For stableScalar bind the selected save directly to the native name. Keep all observation, conversion and handoff events. A mutable source still needs its snapshot before any later argument can change it. Preserve a copy or transfer supplied as the backing for a read. Use the supplied whole backing when separate, otherwise hold a fresh value in native storage before lending. Never turn an existing loan into a copy. When observing a computed owner for selection, transfer a named native temporary to the selected owning home exactly once. Leave source places and borrowed homes alone. Use loanBacking before placing a saved pointer in its own binding. Prepare a read sum in its declared representation before saving. A copied or moved operand uses the selected whole backing. Lend its owner before changing the set of read arms. */
export function savedOperand(
    reading: Reading,
    frame: mut<Frame>,
    use: Use,
    id: BindingRef,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Reserve a single enclosing Keep once before the native alternatives using it. The same operation serves a loan backing and a selected pending result or error. For step-local declarations prepend empty storage in the native block of Binding.scope, outside the distinct guards that initialize and use it. A compiler-generated conditional backing can be released after the surrounding branch, so its empty container also belongs in the native routine prefix. */
export function reserveHome(frame: mut<Frame>, root: BindingRef): void {
    design();
}

/** [lld] Give a newly produced loan its selected whole owned backing. Handle immediate loans with no saved alias and saved loans through the same operation. A fresh lent arm without a separate whole backing takes one native temporary before widening. A native pointer loan of an addressless result needs the selected owned home even without an alias. A whole value or an existing place without cleanup can pass directly. An original borrowed place keeps its identity. When a copied arm is backed by its wider sum, widen into that owner before borrowing its read view. Never assign an arm directly to a wider binding or wrap a view a second time. */
export function loanBacking(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Identify the selected owned home for a copied or moved read or a loan of a newly computed value. A loan of an existing place keeps its existing owner. A temporary can itself be the place of the expression. Install it before the first loan if the binding is undeclared. Use the whole backing only when it is a separate binding with an empty path. The use and its consuming boundary must agree on its type. */
export function backingOwner(reading: Reading, use: Use): BindingRef | null {
    design();
}

/** [lld] Transfer one selected owner. Take a guarded root from its Keep, move a named value, or take from a projected location. Direct observations and consuming projections share this operation. A direct Read names its root even when the selected base of a consuming ArmValue has no separate Location. Use that root to take a guarded owner from Keep itself before consuming its arm. Taking through at() would leave a second occupied slot. A field that leaves a Keep of a type that Mojo ends by itself is recorded once in Tree.hole. Only a whole binding, never a field of that binding, can vacate the enclosing home. */
export function takeOwner(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Read the type of a sum, function or interface in the selected save or whole backing. The save has already received its converted value. The selected save may itself be a read carrier. */
export function savedType(reading: Reading, use: Use): TypeId | null {
    design();
}

/** [lld] Supply the actual native input type after observation to declarations, stores and returns. Use savedType when present, otherwise the expression type. */
export function deliveredType(reading: Reading, use: Use): TypeId {
    design();
}

/** [lld] After observation, a selected sum save determines the native carrier. A copy or move delivers an owner. Other accesses retain the original carrier. An operand in Frame.views is a loan although its binding owns. */
/** [lld] Whether the selected value is supplied by a read. A reference to a complete union and an arm view confer identical read rights. */
export function borrowedValue(reading: Reading, frame: Frame, use: Use): boolean {
    design();
}

/** [lld] Whether addressing this read requires its distinct loan representation. */
export function deliveredRead(reading: Reading, frame: Frame, use: Use): boolean {
    design();
}

/** [lld] Lend an owner once at a read boundary. Preserve an existing read view. Declarations, stores, returns, conversions and direct call inputs all use this rule before typedInput. */
/** [lld] Test whether the selected union read keeps its original storage throughout the local or iteration binding. */
export function wholePlace(
    reading: Reading,
    frame: Frame,
    id: BindingRef,
    source: TypeId,
    value: ExpressionId,
): boolean {
    design();
}

export function wholeLocal(
    reading: Reading,
    frame: mut<Frame>,
    id: BindingRef,
    source: TypeId,
    value: ExpressionId,
): boolean {
    design();
}

export function readInput(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] The loan is never replaced, no wait and no device body needs it as a value, and its place needs no new evaluation. */
function staysPlace(reading: Reading, frame: Frame, id: BindingRef, value: ExpressionId): boolean {
    design();
}

/** [lld] Decide whether the native scalar name at an observation can also name its save. Only a direct Read of a nonmutable scalar binding, emitted as a native reference of exactly the saved type, qualifies. Reject a mutable loan, move, computed expression, projected place, cell, addressable backing, capture or retained home. Require an ordinary unguarded local save with no independent storage demand. Never search later siblings for possible writes. */
function stableScalar(reading: Reading, frame: Frame, use: Use, id: BindingRef, value: ExpressionId): boolean {
    design();
}

/** [lld] Keep an evaluated operand before subsequent native preparation. Preserve its place or selected save. A Keep payload already points at its evaluated owner. Do not stage the accessor as an independent value when preparing a later operand. A final transfer still belongs to the consumer. */
export function earlier(
    reading: Reading,
    frame: mut<Frame>,
    start: uint32,
    use: Use,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Resolve a pending read through the field names introduced by a later unpack. No save, owned transfer, index or computed source can be replayed. */
export function splitRead(reading: Reading, frame: mut<Frame>, use: Use): ExpressionId | null {
    design();
}

/** [lld] Evaluate preceding operands before statements for the next one. Visit the unfinished suffix in reverse insertion order at the same boundary. */
export function beforeParts(
    reading: Reading,
    frame: mut<Frame>,
    start: uint32,
    parts: List<Use>,
    items: mut<IdList<Expression>>,
): void {
    design();
}

/** [lld] Give the result of a call a name in front of the ends written since `start`, because the call runs before them. Move an owned result out of that name. Nothing is written if no end follows. */
export function called(
    frame: mut<Frame>,
    type: TypeId,
    mode: PassingMode,
    start: uint32,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Name a part with a planned release when a later part can fail. The object takes it from the name. */
export function partName(
    reading: Reading,
    frame: mut<Frame>,
    receiver: BindingRef,
    position: uint32,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Whether the input reads the original place because of `sourceUnchanged`. An owned, a changing and a saved input do not, and a type with a planned release does not. */
export function readsOriginal(reading: Reading, frame: Frame, use: Use): boolean {
    design();
}

/** [lld] The loan of the original place in the type of the input. A narrower value gets no copy of its own for that. */
export function originalRead(
    reading: Reading,
    frame: mut<Frame>,
    use: Use,
    value: ExpressionId,
    whole: boolean,
): ExpressionId {
    design();
}

/** [lld] Compare a loan of a value that can be absent with a present value: `x is not None and x.value()[] == "one"`, and the negation for the other relation. A literal other than `null` counts as present whatever its checked type is. Null for every other comparison. */
export function presentCompare(
    reading: Reading,
    frame: mut<Frame>,
    node: Compare<Use>,
    left: ExpressionId,
    right: ExpressionId,
): ExpressionId | null {
    design();
}

/** [lld] The arrow behind a callee whose every use is a direct call, by `Frame.arrow`. Null for every other callee. */
export function directCallee(reading: Reading, frame: Frame, call: Call<Use, Invocation>): ClosureId | null {
    design();
}
