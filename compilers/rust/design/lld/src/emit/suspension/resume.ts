/** [lld]
 * Owns: Typed activation fields and continuation placement.
 * Excludes: Discovering a wait by tracing calls or recursively resuming parents.
 */

import type { Block } from "../../tree/block.js";
import type { Sequence } from "@core/bodies/statements";
import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId } from "../frame/frame.js";
/** [lld] Consume one task through the supplied future or handle ABI. Take failure from the operation point, close from pending, and successful completion from resume. */
export function awaitValue(
    frame: mut<Frame>,
    page: Source,
    wait: Suspension,
    task: ExpressionId,
    direct: boolean,
): ExpressionId {
    design();
}
import type { Frame } from "../frame/frame.js";
import type { Suspension, Resumption, Delivery } from "@program/targets/control/events";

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

/** [lld] Share a terminal delivery end only when all published resume and close paths agree on it. */
export function terminalAwait(frame: mut<Frame>, page: Source, node: Sequence): boolean {
    design();
}
