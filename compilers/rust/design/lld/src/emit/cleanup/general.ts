/** [lld]
 * Use the same physical end decision for exchange and final destruction of a binding.
 * Owns: Rust branches and joins for the supplied general plan.
 * Excludes: Expanding paths into copies or shipping an action interpreter.
 */

import type { Source } from "../frame/source.js";
import type { StepRef } from "@program/targets/control/cleanup";
import type { BindingRef } from "@core/bodies/structure";
import type { EndValue } from "@program/targets/control/cleanup";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Prepared } from "./input.js";
import type { ExpressionId, Frame } from "../frame/frame.js";

/** [lld] Whether the end takes the whole old value of a place that a reference reaches, so that an exchange with the new value has to give it. False when the type of the old value has no end of its own. */
export function displaced(frame: Frame, page: Source, end: EndValue, input: Prepared): boolean {
    design();
}

/** [lld] Whether this side of a choice ends a separate field of the receiver before the join. */
export function endsPart(page: Source, receiver: BindingRef, from: StepRef | null, stop: StepRef | null): boolean {
    design();
}

/** [lld] Whether the installation follows before the join of the enclosing choice. */
export function installs(page: Source, from: StepRef | null, stop: StepRef | null): boolean {
    design();
}

/** [lld] `std::mem::replace` of the prepared place with the prepared value. The result is the old value. */
export function exchange(frame: mut<Frame>, input: Prepared): ExpressionId {
    design();
}
