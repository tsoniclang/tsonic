/** [lld] For a stored generic value use its declared parameter or applied type with unchanged ownership. */
import type { Spelling } from "../../selection/spelling.js";
/** [lld] Use the order already selected for this body when recording saves, jumps and finalizers. */
/** [lld]
 * Owns: Native homes for the selected declarations, implicit inputs and storage obligations.
 * Excludes: Inferring address, lifetime or mutation from use counts.
 * An operand saved before the next argument may be an absent union arm too. Represent it with the same guard as a named union with a planned end.
 */

import type { Loose } from "../../selection/flow/splits.js";
import type { Order } from "../../selection/flow/order.js";
import { design } from "../../../design.js";
import type { EntryKey } from "@program/targets/control/events";
import type { Cleanup, Step, StepRef, Work } from "@program/targets/control/cleanup";
import type { Binding, SelectedBody, Storage } from "@program/targets/control/bodies";
import type { List } from "@platform/list";
import { type borrow, type mut, type uint32, is } from "@platform/core";
import type { Id } from "@base/identity/id";
import { BindingRef, type Point } from "@core/bodies/structure";
import type { Type } from "../../tree/type.js";
import type { Link } from "./link.js";
import type { ClosureId } from "@core/storage/key";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { TypeId } from "@types/rows/type-rows";
import { frameField } from "../../selection/frames.js";
import { scalar } from "../../layout/union.js";
import type { Outcome } from "@program/targets/control/events";

import { Home } from "./frame.js";

/** [lld] Use body.binding(id) for named and generated homes, preserving the owner stamp. */
export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    design();
}

/** [lld] Use body.bindings in position order. A selected device supplier has a fixed layout by supplier.layout, including a parameter and a named local. It needs no host callable storage, direct arrow specialization or end. Give a Keep only to a field of a frame and to an owner with a planned release whose end depends on the way. Every other owner is a variable that Mojo follows. Choose scalar, origin-qualified reference, stable cell, separate initialized parts or frame field. Preserve backing for storage.requiresBacking, escape and address demand. Permit list specialization only from storage.list. Use facts.contents.hasRestrictedField and hasExplicitHook for owned contents. A suspended native routine enters step through its activation. Its unchanged register inputs and scalar captures travel by value from the wrapper even when consumed before the first pause. Do not carry a mutable loan, a box or an owner with an end as a register. Retained homes still follow Storage.suspended. Use frameField for both the maker boundary and a pause. Entry fields are requested by an actual step access, an explicit end or an installation, never by naming a parameter of the maker. A borrowed capture arrives in its final held representation. Give it a populated field in the maker without an empty container. A binding of `placeOnly` and a function value that nothing reads get no type and no field. */
export function homes(link: mut<Link>, body: SelectedBody): List<Home> {
    design();
}

/** [lld] Whether this is a function value without a name that no operand is saved in, beside a direct arrow of the same type. It has no storage, so that the output does not name its type. */
function unread(link: Link, body: SelectedBody, order: Order, position: uint32): boolean {
    design();
}

/** [lld] Mark the operands of a loop test that the test leaves on more than one way. A union with a planned release needs a KeepMaybe there: with an absent operand nothing is to end, and Mojo asks for the end of every value that it follows. */
export function guardTest(link: mut<Link>, body: SelectedBody, decision: Point, storage: mut<List<Home>>): void {
    design();
}

/** [lld] Call once after the projection of the cleanup and before the frame is made. Give each flagged owner with an explicit end a Keep. Mojo has no drop flag, so a followed value would have to end on both sides of the test. The cleanup itself does not depend on this choice. Enter each flagged field of a record in `loose`. */
export function guardFlagged(
    link: mut<Link>,
    body: SelectedBody,
    cleanup: Cleanup,
    storage: mut<List<Home>>,
    loose: mut<Loose>,
): void {
    design();
}

/** [lld] Give each owner that a jump across loops leaves, and that Mojo cannot follow there, a Keep. */
export function guardJumps(link: mut<Link>, body: SelectedBody, storage: mut<List<Home>>): void {
    design();
}

/** [lld] Keep owners that an erased interface, function value or guarded storage can still reach. The number of fields in a struct never requires an erased origin. The type of a Keep with a loan for change has one too. An owner whose fields leave one by one gets none, and neither does one that only borrows the place. See part 3 §3. */
export function guardLent(link: mut<Link>, body: SelectedBody, storage: mut<List<Home>>): void {
    design();
}

/** [lld] Give each owner that some of the ways through a native finalizer end behind it, and others do not, a Keep. Only for a body that cannot wait. */
export function guardFinalizers(link: mut<Link>, body: SelectedBody, cleanup: Cleanup, storage: mut<List<Home>>): void {
    design();
}

/** [lld] Mark the owners that the entries from this one on end, until the destination is reached. */
function markEntries(cleanup: Cleanup, first: EntryKey, marks: mut<Uint32Vector>): void {
    design();
}

/** [lld] Supply each binding with an explicit physical end once. Automatic native destruction suffices only with the required visibility, support and timing. */
export function retained(body: SelectedBody, storage: List<Home>): List<BindingRef> {
    design();
}

/** [lld] One native type for the value and its vacancy wrapper. A variable shared by closures has the type of its value. In an activation declaration use the corresponding Self origin parameters throughout the nested type. The maker supplies their actual arguments. */
/** [lld] The Keep of a local. A direct arrow keeps its captures and not a function value. Every home that becomes a Keep takes its type here. */
export function keptType(link: mut<Link>, row: Binding, arrow: ClosureId | null): Id<Type> {
    design();
}

export function storageType(link: mut<Link>, row: Binding, guarded: boolean): Id<Type> {
    design();
}

/** [lld] A nullable or tagged type with a planned release in a variable with a name in the source. An absent or plain arm of it has nothing to end, but Mojo asks for the end of every value that it follows. So `homes` keeps such an owner in a Keep. A capture stays in its environment. */
function union(link: Link, type: TypeId): boolean {
    design();
}

/** [lld] The bindings whose whole end stands under a flag, in an ordered end with a condition or in an arm of a guarded step. A field that ends so is entered in `loose`. */
function flagged(cleanup: Cleanup, count: uint32, loose: mut<Loose>): Uint32Vector {
    design();
}

/** [lld] Follow the steps of one arm up to its join. A nested guarded step continues at its own join, and its arms are read by `flagged`. */
function markArm(
    steps: List<Step>,
    first: StepRef | null,
    join: StepRef | null,
    marks: mut<Uint32Vector>,
    loose: mut<Loose>,
): void {
    design();
}

/** [lld] Mark the root of an end without a path. An end of one field of a record is entered in `loose` instead. */
function markEnd(work: Work, marks: mut<Uint32Vector>, loose: mut<Loose>): void {
    design();
}

/** [lld] The operands without a name whose scope this way leaves and whose type is a union with a planned release. */
function markCrossed(link: mut<Link>, body: SelectedBody, way: Outcome | null, marks: mut<Uint32Vector>): void {
    design();
}

/** [lld] The type of the field of a frame for this home. A home of an arrow has the type of its captures, every other one its storage type. */
export function fieldForm(link: mut<Link>, row: Binding, home: Home): Id<Type> {
    design();
}

/** [lld] An operand that takes over a direct arrow gets the home of an arrow: the type of the captures, with its own field, end and guard. */
export function adoptArrow(link: mut<Link>, arrow: ClosureId, storage: mut<List<Home>>, position: uint32): void {
    design();
}

/** [lld] Keep the actual field spelling on its storage home so construction, resume and departure use the same member. Reserve the frame protocol and cleanup flags, then authored names and finally generated storage. */
/** [lld] Give authored fields their names before generated ones. Try all shared candidates for a generated field before using a suffix. */
export function nameFields(body: SelectedBody, cleanup: Cleanup, storage: mut<List<Home>>, spelling: Spelling): void {
    design();
}
