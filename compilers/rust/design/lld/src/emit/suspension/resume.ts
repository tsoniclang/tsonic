/** [lld]
 * Owns: Typed activation fields and continuation placement.
 * Excludes: Discovering a wait by tracing calls or recursively resuming parents.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Suspension, Resumption, Delivery } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Block } from "../../tree/block.js";

/** [lld] Consume one task through the supplied future or handle ABI. Take failure from the operation point, close from pending, and successful completion from resume. A void delivery runs the same events without a native result binding. */
export function awaitValue(
    frame: mut<Frame>,
    page: Source,
    wait: Suspension,
    task: ExpressionId,
    direct: boolean,
): ExpressionId | null {
    design();
}

/** [lld] Store the live bindings, backing coordinates, pending child or offer and the active context before arming notification. Return this suspension’s close arm. Resume a ready Rust poll immediately. */
export function suspend(frame: mut<Frame>, page: Source, wait: Suspension, active: Resumption): Block | null {
    design();
}

/** [lld] Receive once at the supplied ready or resumed point. Restore the same context and route value, failure, request or exhaustion without reentering the prefix. */
export function resume(
    frame: mut<Frame>,
    page: Source,
    wait: Suspension,
    active: Resumption,
    delivery: Delivery,
): void {
    design();
}
