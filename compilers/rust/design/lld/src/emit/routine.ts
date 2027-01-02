import type { Run } from "../tree/run.js";
import type { SourceSite, Refusal } from "@program/targets/refusal";
import { design } from "../../design.js";
import type { mut } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Frame } from "./frame/frame.js";
import type { Source } from "./frame/source.js";
import type { Block } from "../tree/block.js";
import type { Routine, Effects } from "../tree/routine.js";

/** [lld]
 * A routine with a conditional driver uses its disposal contexts in requirement order. Keep a concrete driver for unconditional work.
 * Bind nested functions to their enclosing generic operands and carry the same predicates.
 * Retain a method's projected release predicate on its owner parameter alongside its loan and scalar predicates.
 * Combine the ordinary parameter predicates with computed values, reads, scalar operations, union joins and structural questions once the generic header is known.
 * Derive the address and the origin links from the written signature. Use the same aggregate
 * storage as its rendered type to enumerate internal lifetimes of the inputs and result.
 * A bare binder, including an optional binder, has no separate lifetime slots in the signature.
 * Name the result in the same binder scope as inputs after peeling the task.
 * Give the origin of a whole reference its lifetime even when the selected element would pass by value in a closed routine.
 * Owns: Rust signatures, execution form and completion of one native item.
 * Read declaration comments from CommentGroup.items. Keep documentation and trailing lines on their declaration.
 * Reuse the same line storage for statement comments. Treat docs inside a function as ordinary comments.
 * Use the result origin for a shared function and retain separate parameters for the implementation and its method.
 * Apply the result origin lifetime to a whole-enum reference when the body returns such an address.
 * Preserve the loan of the binder under Option, including its declared origin, independently of the witness type.
 * Excludes: Converting a producer to a second entry by inspecting consumers.
 */

/** [lld] SequenceBody and AsyncSequence require a resumable producer. A Task requires a pinned activation exactly when canSuspend. Ordinary and ConstructorBody never do. */
export function needsFrame(body: SelectedBody): boolean {
    design();
}

/** [lld] A SequenceBody seals one named producer. Use the initial closed entry for its unopened state. At each yield retain the selected resume point and context, active ends and places from Resumption.live and support. Its mutable step and consuming close use their own selected failure contracts. AsyncSequence keeps the waiting request gate. */
/** [lld] Mark the first receiver from the selected RoutineName. Bind the selected implicit and authored parameters, result and failure type and put the completed block in its lexical, ready or pinned Rust form. */
/** [lld] Apply independentInput only to owned or writable parameter contents, counting the receiver. Keep the lifetime of its address. A native one-shot closure owns its record and lends it to the selected body. */
export function sealRoutine(frame: mut<Frame>, page: Source, block: Block, effects: Effects): Routine | Refusal {
    design();
}

/** [lld] Return the selected leading or trailing comment lines, with documentation enabled only for declarations. */
export function sourceNotes(
    frame: mut<Frame>,
    page: Source,
    site: SourceSite,
    trailing: boolean,
    docs: boolean,
): Run<string> | null {
    design();
}
