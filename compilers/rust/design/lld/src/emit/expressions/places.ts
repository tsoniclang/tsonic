/** [lld]
 * Follow the written path and the selected storage together. Indexing
 * selects the stored element. An arm selects its published image and
 * subsequent fields use that image, including during a change through a loan.
 * Dereferencing a loan preserves the physical owner. A field advances to the stored member of that owner, including after a dereference.
 * Resolve the physical owner and its fields through the binding correspondence.
 * Keep the written binding for order, address, modes and generic obligations.
 * A saved index can be a local, a checked constant or a symbolic operand.
 * Use the operand translation without acquiring the underlying place again.
 * At a root held by value omit only the first dereference of its source loan.
 * Owns: Prepared Rust lvalues and observations.
 * A saved mutable reference is a reborrow when the binding is another loan.
 * Excludes: Creating earlier mutable loans or recovering locations from matching expressions.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import { BindingRef } from "@core/bodies/structure";
import type { ModuleConstantKey } from "@core/storage/key";
import type { borrow, mut, uint32 } from "@platform/core";
import type { Component, Location, Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Binding } from "../../tree/binding.js";

/** [lld] Read the selected type after one field, arm, index or dereference for both the place and its end. */
export function componentType(part: Component): TypeId {
    design();
}

/** [lld] Use the receiver's corresponding storage for physical field and
 * pattern paths. Retain the written binding for addressing its place. */
export function receiverField(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    index: uint32,
    write: boolean,
): ExpressionId {
    design();
}

/** [lld] Read a module constant by its name. Records the use of that name, so the printer omits a home that no code names.
 * Called by reads and stores of module storage in expressions/expression and statements/statement. */
export function moduleConstant(frame: mut<Frame>, page: Source, key: Id<ModuleConstantKey>): ExpressionId {
    design();
}

/** [lld]
 * A named number constant stays its own pattern of a match. Null for any other key, and for a constant whose loan escapes.
 */
export function namedConstant(frame: mut<Frame>, page: Source, key: Use): ExpressionId | null {
    design();
}

/** [lld] The sole constructor of a Rust indexed place, shared by projection and saved-index paths.
 * Use the original selector once. The caller has consumed its own Bound or static proof. */
export function indexedPlace(
    frame: mut<Frame>,
    owner: ExpressionId,
    index: ExpressionId,
    fixed: boolean,
): ExpressionId {
    design();
}

/** [lld] Use the occupancy slot for a guarded local, reserved save, movable capture or separated field. A field supplies its native name directly. An end or move takes the owner, a loan projects in place. Take the value at the move. The invocation owns any later explicit vacancy. */
export function ownerValue(
    frame: mut<Frame>,
    root: BindingRef | Id<Binding>,
    take: boolean,
    write: boolean,
): ExpressionId {
    design();
}

/** [lld] Load the selected root of a projection, including module storage. */
export function location(frame: mut<Frame>, page: Source, place: Location): ExpressionId {
    design();
}

/** [lld] Address the evaluated root and path with their original saved selectors. Use a writable arm or element for a store or change loan. Do not activate a later right. */
export function selectPlace(
    frame: mut<Frame>,
    page: Source,
    place: Location,
    value: ExpressionId,
    write: boolean,
): ExpressionId {
    design();
}

/** [lld] Read the place from the selected body or the unique checked backing from the use for the complete lent projection. Preserve saved selectors. */
export function projectionPlace(page: Source, use: Use): borrow<Location | null, page | use> {
    design();
}

/** [lld] Form a reference to an installed native place under the access granted for this use. Project a change only under an exclusive grant. Never copy the referent. */
export function placeReference(frame: mut<Frame>, place: ExpressionId, write: boolean): ExpressionId {
    design();
}

/** [lld] Evaluate a result that nobody reads. Omit quiet expressions. For an implicit
 * copy, observe the original place once by shared reference. Calls, checked projections,
 * failures and transfers keep their order. An explicit clone remains a call.
 */
export function discard(frame: mut<Frame>, value: ExpressionId): void {
    design();
}

/** [lld] If a comparison has a string literal, compare slices. A literal lends its static bytes. Each operand is evaluated once. */
export function compared(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    value: ExpressionId,
    other: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Use a literal directly for a read of text, retaining a static loan when a value has been placed behind a shared address. */
export function literalRead(frame: mut<Frame>, value: ExpressionId): ExpressionId | null {
    design();
}

/** [lld] Form an immediate or granted address. Only a read of an owned unsliced interface goes through the box. Return a static str for an ordinary literal read. A selected whole string input borrows the String itself. */
export function borrowPlace(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    value: ExpressionId,
    reference: boolean,
): ExpressionId {
    design();
}

/** [lld] Does the element have a native coercion from a function item or concrete box at its staging site? */
export function coercedItem(page: Source, type: TypeId): boolean {
    design();
}

/** [lld] Whether a use only reads a union at its place. Such a use stays that place, because the read enum lends each arm out of it. Called by the use itself and by calls that keep an earlier argument. */
export function readsUnion(page: Source, use: Use): boolean {
    design();
}

/** [lld] Resolve the native reference representation of a selected field, call, machine projection or binding before copying or comparing it.
 * A declared call supplies its result binding. A generated copy is owned.
 * Use pointer on the whole result, keeping optional addresses in the payload. A member or machine projection that has followed an address already yields the place. Never tag that load as another reference. */
export function readAddress(frame: Frame, page: Source, use: Use, value: ExpressionId): boolean {
    design();
}

/** [lld] Record the mutable access that Rust requires of every owner up to the first stored address. */
/** [lld] The name of the field at the start of the path, when it has left its holder. */
export function separatedHome(frame: Frame, place: Location): Id<Binding> | null {
    design();
}

export function markPlace(frame: mut<Frame>, page: Source, place: Location, whole: boolean): void {
    design();
}

/** [lld] Construct one let. Supply the native binding type where the initializer requires coercion or lacks a type. */
export function bindValue(
    frame: mut<Frame>,
    page: Source,
    id: BindingRef,
    value: ExpressionId,
    authored: boolean,
): void {
    design();
}

/** [lld] Install the observed result once in its preselected home before any following child that can invalidate it. */
export function save(frame: mut<Frame>, page: Source, id: BindingRef, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Whether the value is a bare read of the place itself. Its installation is still recorded. */
export function sameHome(frame: Frame, place: ExpressionId, value: ExpressionId): boolean {
    design();
}
