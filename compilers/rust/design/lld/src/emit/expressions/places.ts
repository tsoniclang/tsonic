/** [lld]
 * Owns: Prepared Rust lvalues and observations.
 * Excludes: Creating earlier mutable loans or recovering locations from matching expressions.
 */

import { design } from "../../../design.js";
import { type TypeId } from "@types/rows/type-rows";
import { type Location, type Use } from "@program/targets/control/events";
import type { Source } from "../frame/source.js";
import { type borrow, type mut, type uint32 } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Id } from "@base/identity/id";
import type { Binding } from "../../tree/binding.js";
import { BindingRef } from "@core/bodies/structure";
import type { ModuleConstantKey } from "@core/storage/key";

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

/** [lld] Use the occupancy slot for a guarded local, reserved save or movable capture. An end or move takes the owner, a loan projects in place. */
export function ownerValue(frame: mut<Frame>, root: BindingRef, take: boolean, write: boolean): ExpressionId {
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

/** [lld] Use the supplied place or a unique checked backing for the complete lent projection. Preserve saved selectors. */
export function projectionPlace(page: Source, use: Use): borrow<Location | null, use> {
    design();
}

/** [lld] Form an immediate or granted address. Only a read of an owned unsliced interface goes through the box. */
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

/** [lld] Resolve the native reference representation of a selected field, call, machine projection or binding before copying or comparing it. */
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

/** [lld] At observe choose a copy, move, loan or pure selection. Keep an owned save intact until delivery. For a direct mutable read without a place use wholeBacking to mark an owned root mutable. Respect the receiving mode of an unsaved copy and retain any saved observation before addressing it. */
export function observe(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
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
