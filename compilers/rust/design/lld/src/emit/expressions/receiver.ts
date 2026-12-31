/** [lld]
 * Declare separate fields provisionally. Installation and observation determine which need space.
 * Owns: The receiver of a constructor whose fields arrive one by one.
 * Allocate constructor parts with the same original field types that the struct definition uses.
 * Excludes: The installation of one value into a field.
 */

import { design } from "../../../design.js";
import type { BindingRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Assemble the selected receiver only after all installs have succeeded. Pass each logical field through the physical initializer selected by the packed layout. */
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
