/** [lld]
 * Owns: What the shared compiler proved about a choice, and the native tests of its labels.
 * Excludes: The order of the arms and their bodies.
 */

import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";
import type { Arm, Choose } from "@core/bodies/statements";
import type { ConstantId } from "@core/storage/constant";
import type { Use } from "@program/targets/control/events";
import type { mut, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";

/** [lld] True if every arm but the default has only label constants and no guard. */
export function constantChoice(node: Choose<Use>): boolean {
    design();
}

/** [lld] The answer that is proved for a decision in the active context. An Impossible yes answers false and an Impossible no answers true. Null if both or neither are possible, without a decision, and at an event that cannot be reached. */
export function settled(reading: Reading, frame: Frame, decision: Point | null): boolean | null {
    design();
}

/** [lld] The decision after which nothing of the arm is tested any more: the joint decision, or that of the last key. */
export function lastDecision(arm: Arm<Use>): Point | null {
    design();
}

/** [lld] The subject compared with each label by the native equality, joined by `or` in label order. */
export function labelTest(
    reading: Reading,
    frame: mut<Frame>,
    subject: ExpressionId,
    labels: List<ConstantId>,
): ExpressionId {
    design();
}

/** [lld] Write a test that decides nothing. Its effects stay, and a name in it counts as used. A truth value leaves no text. */
export function discard(frame: mut<Frame>, test: ExpressionId): void {
    design();
}
