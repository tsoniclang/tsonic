import type { TaskStart } from "../../tree/expression.js";
/** [lld]
 * Only a structure whose selected cleanup changes it receives mut self in the step implementation.
 * When the owner is a generic application print the selected release binders after impl. The argument list beside the owner has no bounds.
 * Owns: Release signatures and task and call result conventions.
 * A queued step carries the end implementation that owns the applied receiver.
 * Print the optional witness on the selected release trait, keeping executor conventions separate.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../../design.js";
import { type owned, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { TypeEnd, Enumeration } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import type { Writer } from "../writer.js";

/** [lld] The runtime forwards the same release marker through arrays and containers. */
export function projectCarrier(out: mut<Writer>, route: string, carrier: string, array: boolean): void {
    design();
}

/** [lld] Begin a call to a consuming operation. */
export function endCall(out: mut<Writer>, fails: boolean, executor: boolean): void {
    design();
}

export function endTail(out: mut<Writer>, executor: boolean): void {
    design();
}

/** [lld] The form of one release function: whether it can fail, its executor, whether it changes the owner and whether it is small enough for `#[inline]`. */
export class ReleaseForm implements ImplicitlyCopyable {
    witness: string;
    binders: string;
    readonly fails: boolean;
    readonly executor: string | null;
    readonly changes: boolean;
    readonly small: boolean;
    constructor(fails: boolean, executor: owned<string | null>, changes: boolean, small: boolean) {
        design();
    }
}

/** [lld] The number of actions or arms up to which a generated release has `#[inline]`. */
export const smallRelease: uint32 = 8;

/** [lld] Print the implementation binders and end trait up to the receiver type. */
export function releaseTrait(out: mut<Writer>, form: ReleaseForm): void {
    design();
}

/** [lld] Complete a release header after the caller has printed the receiver application. */
export function releaseSignature(out: mut<Writer>, form: ReleaseForm): void {
    design();
}

export function releaseHeader(out: mut<Writer>, name: string, form: ReleaseForm): void {
    design();
}

/** [lld] Resolve group identity to its path in the shared types module. */
export function queueName(group: uint32 | null): string {
    design();
}

/** [lld]
 * What implements the step of a group. In a tied group a value on the work stack holds a loan. Then the queue has one lifetime, and
 * the owner names the same for each of its own: `impl<'a> Step<EndGroup0<'a>> for Left<'a, 'a>`.
 */
export class StepOwner implements ImplicitlyCopyable {
    declaration: TypeEnd | Enumeration | null;
    readonly name: string;
    readonly lifetimes: uint32;
    readonly tied: boolean;
    readonly changes: boolean;
    constructor(name: owned<string>, lifetimes: uint32, tied: boolean, changes: boolean) {
        design();
    }
}

/** [lld] Close the release implementation when present and print the step trait up to the receiver. Use the supplied binders and the lifetime of the shared queue. */
export function stepTrait(
    out: mut<Writer>,
    queue: string,
    form: ReleaseForm,
    binders: string,
    stepOnly: boolean,
): void {
    design();
}

/** [lld] Begin the step after its applied owner. Track the queue and executor until the end of the step. */
export function stepSignature(out: mut<Writer>, queue: string, executor: string | null, changes: boolean): void {
    design();
}

export function endStep(out: mut<Writer>): void {
    design();
}

/** [lld] Whether a value on the work stack of the group holds a loan. */
export function tied(tree: Tree, name: string): boolean {
    design();
}

/** All Step implementations use the lifetime of the same work queue, including callable values. */
export function stepOwner(
    tree: Tree,
    name: string,
    lifetimes: uint32,
    group: uint32 | null,
    changes: boolean,
): StepOwner {
    design();
}

export function beginTask(out: mut<Writer>, completion: boolean): void {
    design();
}

/** [lld] Apply propagation only to a failing call. Unwrap a verified infallible result. */
export function callResult(out: mut<Writer>, fails: boolean | null, propagate: boolean): void {
    design();
}

export function openCall(out: mut<Writer>, effect: boolean | TaskStart): void {
    design();
}

export function closeCall(out: mut<Writer>, effect: boolean | TaskStart, executor: string | null): void {
    design();
}

/** [lld] The function that ends the result of a started task, as the last argument of started. The task owns it, so a result that
 * needs an executor takes a clone. The name of that executor is null inside of a routine, which knows its own. Called by
 * module for exported tasks, with the last input of the wrapper, and by code for a launch. */
export function taskResult(out: mut<Writer>, release: uint32, executor: string | null): void {
    design();
}

/** [lld] The same for a result that stays inside of the waiting frame. The function borrows the executor of that frame. Called by
 * frame for a contained task and by statement for a yielded value. */
export function heldResult(out: mut<Writer>, release: uint32): void {
    design();
}
