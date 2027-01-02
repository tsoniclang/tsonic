/** [lld] Read the declared shape for the argument in this definition. A binder carries its own internal origins.
 * Only an expanded record has trailing origin arguments. Validate their full count and order, and preserve the
 * remaining type arguments. A missing position in an expanded representation is a contract violation. */
import type { Use } from "@program/targets/control/events";
import type { InstanceId } from "@core/storage/key";
/** [lld] A mutable input used for changes in the body needs a MutOrigin parameter. Retain it at the matching position of the constructed receiver. When the only operation is storing the loan use the existing field origin. Project an existing immutable slot by its actual named place. */
import type { Binding } from "../../tree/binding.js";
/** [lld] Map positions in a declaration onto one set of Mojo change origins. Layout owns the numbering and projection. Follow the complete field path of each shared result binding, including the positions within a nested constructor. Origins at value uses belong to expressions/origins. * For a nested loan compare the store to the receiver field, the actual input place, and the called constructor's result path. Use the unique matching path only if every reachable store agrees. Follow completed answers with a stack of open constructors. Conflicting paths, missing evidence and cycles retain all candidate positions, each supplied by the input's own origin.
 * For a whole record moved directly into one field, project the input's positions in order from the start of that field. Require the same type and a direct transfer from this binding at every reachable assignment. These are distinct carried positions, not competing suppliers for one position.
 */
import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { mut, uint32 } from "@platform/core";
import type { BindingRef } from "@core/bodies/structure";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { TypeId } from "@types/rows/type-rows";
import type { Run } from "../../tree/run.js";
import type { Type } from "../../tree/type.js";
import type { Link } from "./link.js";

/** [lld] Give the origins in one stored type their own input parameters. A constructor
 * or a typed release step reuses those parameters throughout its signature and body. */
export function argumentLoans(link: mut<Link>, value: Id<Type>): Id<Type> {
    design();
}

/** [lld] Enter the explicit constructor with the closed class arguments. Bind the
 * origins inside each argument by declaration position, independently of every other
 * argument. Keep the arguments even when no origin parameter is needed. */
export function bindArguments(link: mut<Link>, owner: TypeId, value: Id<Type>): void {
    design();
}

/** [lld] Only an active constructor supplies a class parameter. With no constructor arguments, skip the lookup before inspecting the result type. Types that
 * happen to equal an application do not select that parameter. */
export function boundArgument(link: Link, owner: TypeId, declared: TypeId | null): Id<Type> | null {
    design();
}

/** [lld] Put those arguments in the receiver. A storage argument for a borrowed
 * parameter keeps the same inner type. Project its change origin with storageOrigins.
 * Leave the constructor context when the receiver is complete. */
export function finishArguments(link: mut<Link>, owner: TypeId, value: Id<Type>): Id<Type> {
    design();
}

/** [lld] Frame and descriptor conventions with one opaque mutable origin keep their single protocol parameter. */
export function protocolChanges(link: mut<Link>, present: boolean): Run<Type> | null {
    design();
}

/** [lld] Give the header the names selected for all its independent change positions. Use the target allocator to avoid collisions after spelling. */
export function headerChanges(link: mut<Link>, type: TypeId): Run<Type> | null {
    design();
}

/** [lld] Include change positions owned by a supplied type even when the enclosing
 * record has no change positions of its own. */
export function hasChangeSlots(link: Link, type: TypeId): boolean {
    design();
}

/** [lld] Use the same projection order as for fields. A shared argument uses the immutable form of each actual member of source. A writable formal has a mutable parameter per position. Descend only into the finite type arguments of a record, using each argument's name on the source for a shared view. Project each supplied slot once and reuse the type in storage. Recursive fields stop at the record header. */
export function argumentOrigins(link: mut<Link>, type: TypeId, value: Id<Type>, source: Id<Type> | null): Id<Type> {
    design();
}

/** [lld] For two saved records join corresponding change positions. Never join independent fields with each other. */
export function joinedOrigins(
    link: mut<Link>,
    type: TypeId,
    value: Id<Type>,
    first: Id<Type>,
    second: Id<Type>,
): Id<Type> {
    design();
}

/** [lld] Project each change position of the whole type onto Self, or onto a named input when the caller supplies it. */
export function objectOrigins(link: mut<Link>, type: TypeId, value: Id<Type>, record: Id<Type> | null): Id<Type> {
    design();
}

/** [lld] For a mutable loan of a class parameter, use the supplied parameter as the
 * pointer target and the field's trailing change slot as its origin. Apply this once
 * the constructor, writable input, shared view or inferred input has its final slots. */
export function storageOrigins(link: mut<Link>, type: TypeId, value: Id<Type>): Id<Type> {
    design();
}

/** [lld] Use the same trailing change slots for a constructor result and a routine input. Keep origins owned by type arguments within those arguments. Join all contributing inputs at shared recursive slots. */
export function resultOrigins(link: mut<Link>, type: TypeId, value: Id<Type>): Id<Type> {
    design();
}

/** [lld] Substitute the header origins into the type of a stored field or union arm. During recursive construction the destination uses the same joined origins as the result. A pointer contributes its own position before any position in the pointee. */
export function fieldOrigins(link: mut<Link>, owner: TypeId, field: uint32, type: Id<Type>): Id<Type> {
    design();
}

/** [lld] Return the origin of the input pointer. An input to a shared recursive position gets its own parameter. */
export function storedOrigin(link: mut<Link>, body: SelectedBody, input: BindingRef): Id<Type> | null {
    design();
}

/** [lld] Project the change positions inside an input onto those of its destination. Use independent parameters for overlapping recursive positions. A field declared as a type parameter keeps loans inside the argument itself, even when the method is closed. Skip the outer position for an input that itself is borrowed for change. Leave origins that the object does not store open. */
export function inputOrigins(link: mut<Link>, body: SelectedBody, input: BindingRef, type: Id<Type>): Id<Type> {
    design();
}

/** [lld] Project an immutable result onto a mutable field carried by the argument only when every reachable return names that argument and the same field. Otherwise retain the argument as a whole. */
export function returnedField(
    link: mut<Link>,
    body: SelectedBody,
    source: BindingRef,
    name: Id<Binding>,
): Id<Type> | null {
    design();
}

/** [lld] An owned interface input with an empty constructor result binding admits no argument with a loan. A wrapper may use this proof only for its single owned descriptor field when every selected initialization proves it. */
export function independentConstruction(link: Link, id: InstanceId): boolean {
    design();
}

/** [lld] For a direct host value saved exactly once, apply the same proof as its constructor or its owned result signature. */
export function independentValue(link: Link, body: SelectedBody, use: Use): boolean {
    design();
}

/** [lld] Inspect the owned returns in the selected handoffs. Every one must construct such a value. No returns, a forwarded input and an empty binding alone prove nothing. */
export function independentReturn(link: Link, body: SelectedBody): boolean {
    design();
}
