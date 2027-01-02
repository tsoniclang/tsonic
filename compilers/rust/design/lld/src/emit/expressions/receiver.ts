import type { Block } from "../../tree/block.js";
/** [lld]
 * Supply the arguments of an applied unit struct at construction. It has no field from which Rust could infer a const parameter.
 * Resolve the physical owner and its fields through the binding correspondence.
 * Keep the written binding for order, address, modes and generic obligations.
 * If direct construction does not apply, combine a provisional field or receiver declaration with its first unconditional installation in the same block. Preserve the statement order and keep conditional slots separate.
 * Declare separate fields provisionally. Installation and observation determine which need space.
 * Owns: The receiver of a constructor whose fields arrive one by one.
 * Allocate constructor parts with the same original field types that the struct definition uses.
 * Match each first installation to its declared slot. Consume exactly one adjacent unannotated temporary when it has one reader. Preserve the installation sequence in the returned aggregate.
 * Retain the marker when transferring construction fields.
 * At a temporary constructor slot substitute only parameters in this routine’s scope. A closed implementation uses its concrete fields.
 * Excludes: The installation of one value into a field.
 */

import { design } from "../../../design.js";
import type { BindingRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Assemble the selected receiver only after all installs have succeeded. Pass each logical field through the physical initializer selected by the packed layout. For a phantom marker, keep the binding type arguments even when the installs become one literal. */
export function completeReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): ExpressionId {
    design();
}

/** [lld] Make the receiver and its separate fields options. Called at a conditional completion and at a choice whose one side ends a
 * field, both before the routine is printed. */
export function markReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): void {
    design();
}

/** [lld] At the selected completion, assign the assembled receiver once before entering the continuation. */
export function assembleReceiver(frame: mut<Frame>, page: Source, conditional: boolean): void {
    design();
}

/** [lld] Reserve the constructor receiver's selected native field homes before the first assignment. Outcomes.completesReceiver selects the assembly point. */
export function declareReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): void {
    design();
}

/** [lld] A straight sequence of first installations returned at completion is a literal in installation order. Keep all steps for intermediate observations, failure, other work or source notes. */
export function constructorBlock(frame: mut<Frame>, page: Source, receiver: BindingRef, block: Block): Block {
    design();
}
