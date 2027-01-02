/** [lld]
 * Print the associated context before each static method that uses one.
 * The context is a Copy input. Plain implementations use the unit value.
 * Dereference just the inputs marked as copies by the implementation,
 * independently of whether the static call carries a receiver.
 * The non-parameterized disposal trait supplies the context projection.
 * A disposal method transfers a task or runs the selected end, never both.
 * Its associated context borrows the driver or unit, as chosen by the
 * implementation. Only ordinary ends can propagate errors to the caller.
 * In each structural field accessor bind the returned loan to the outer input reference.
 * A payload of the input may have its own independent lifetime.
 * Emit only requested reads, writes and consuming projections. A bare payload passes through. Unbox a recursive arm only when moving it.
 * A structural question matches a reference to its subject. Render each field as an optional loan from the accepting arm and no projection from a rejected arm.
 * A joined union prints its associated payload and the injections and discriminators used by the routine. Collapsed arms use the value directly. Tagged arms use their stored variant.
 * Declare Of over the bound entries and define it by the image only on an implementation.
 * A trait declares its typed constant. Each implementation initializes it from its supplied answer.
 * Quantify the receiver before the implemented trait. Put the method prerequisites after the receiver.
 * Print the associated read type as a bound on the trait and a definition in its implementations.
 * An associated function has no receiver. Its first formal is a0 and each recorded input uses its own source position, including conversions and the optional executor.
 * Forward each read marked by the trait plan as a value using one dereference. The receiver is input zero. No operand order or modes are recovered here.
 * Keep Clone available under its own field bounds even when Copy is conditional. Phantom fields require no operation.
 * Use the selected release arguments in the ordinary type printer between the trait and signature. Retain the declaration arguments for a universal receiver.
 * Keep source origins independent of field spelling. The field table includes generated captures.
 * Use _identity for empty reference classes and _ts0_stride for a conditional identity marker. Their contents are never read.
 * Record authored declarations of structures and fields at their emitted words. Do not record markers, uniqueness padding or synthetic storage.
 * Omit a plain unit return in trait declarations and implementations. A fallible unit method still returns Result.
 * Name all the stored type parameters on an applied release and on Drop. Do not add a release requirement to Drop.
 * Apply trait arguments at an implementation and declare binders at its definition. A static trait has no boxed release or boxed receiver.
 * An applied owner declares its fixed lifetimes before its type parameters. Copy and Clone on generic structures require only their stored fields. Keep the existing operations for type-only typed indices.
 * Owns: Structs, traits and their impl blocks.
 * Declare the parameters of an applied struct at the definition.
 * Write a function-result PhantomData marker. Derive no trait that would constrain the domain of a typed index. Use only its real integer field for equality, hashing and debug formatting.
 * For a native descent take the links or vector out of the original receiver. Visit children in reverse order, emptying each before its automatic end. No node invokes Drop on a populated descendant.
 * Excludes: Choosing ownership, control flow or evaluation order.
 * Use the field plan to mark only the enclosing struct and affected getters. Bind a generated
 * parameter explicitly when the field cannot be used as a snake case parameter.
 * The interface end uses the same tree and step declaration as a concrete queued end.
 * Print the struct declaration once. Print each typed end independently with its own receiver application and its own bounds.
 * Include the selected receiver arguments on the implementation of a thread promise.
 * Dereference exactly the read arguments of a by-value selected function, excluding any trailing executor.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";
import { type SliceView, type Struct, type TypeEnd, type ThreadImplementation, type Trait } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

export function structure(out: mut<Writer>, tree: Tree, row: Struct): void {
    design();
}

/** [lld] Print one selected end using its own parameter list and receiver arguments. */
export function releaseImpl(out: mut<Writer>, tree: Tree, row: TypeEnd): void {
    design();
}

export function trait(out: mut<Writer>, tree: Tree, row: Trait): void {
    design();
}

export function sliceView(out: mut<Writer>, tree: Tree, row: SliceView): void {
    design();
}

export function threadImplementation(out: mut<Writer>, tree: Tree, row: ThreadImplementation): void {
    design();
}
