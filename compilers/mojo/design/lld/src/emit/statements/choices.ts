/** [lld] For a stored read test the Variant before selecting the loan for a label. Compare the projected value. */
/** [lld]
 * Owns: What the shared compiler proved about a choice, and the native tests of its labels.
 * Data and work: Compare a constant label against the active payload of a nullable subject. Use the same
 *   representation for a mixed chain and an all-constant chain.
 * Excludes: The order of the arms and their bodies.
 */

import { design } from "../../../design.js";
import type { Arm, Choose } from "@core/bodies/statements";
import type { Point } from "@core/bodies/structure";
import type { ConstantId } from "@core/storage/constant";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { test } from "../values/union.js";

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

/** [lld] The value that the labels are compared with, its type, and whether an earlier label has excluded `null`. */
export class LabelSubject implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly value: ExpressionId;
    readonly present: boolean;
    constructor(type: TypeId, value: ExpressionId, present: boolean) {
        this.type = type;
        this.value = value;
        this.present = present;
    }
}

/** [lld] Whether one of the labels is `null`. The arms behind it compare the value itself. */
export function namesNull(reading: Reading, labels: List<ConstantId>): boolean {
    design();
}

/** [lld] Whether a label is compared with one stored arm of the subject: the subject is a union with fields or a native choice. */
export function storedArms(reading: Reading, frame: Frame, subject: LabelSubject): boolean {
    design();
}

/** [lld] Whether the switch is a native match: the subject is a value of a number, truth value or text, every arm but the last has one label, and the plan has decided no arm. */
export function nativeMatch(reading: Reading, frame: Frame, node: Choose<Use>, type: TypeId): boolean {
    design();
}

/** [lld] The subject compared with each label by the native equality, joined by `or` in label order. `null` is `x is None`. A label of a union with fields or a native choice first tests the tag of its arm and then compares the value that is stored in it. Another label of an Optional is `x is not None and x.value()[] == key` until `null` is excluded, and `x.value()[] == key` afterwards. */
export function labelTest(
    reading: Reading,
    frame: mut<Frame>,
    subject: LabelSubject,
    labels: List<ConstantId>,
): ExpressionId {
    design();
}

/** [lld] Write a test that decides nothing. Its effects stay, and a name in it counts as used. A truth value leaves no text. */
export function discard(frame: mut<Frame>, test: ExpressionId): void {
    design();
}

/** [lld] A run of alternative keys is one short-circuit search. Evaluate the next key only on a miss and complete the reached tests in reverse order before the joint decision. The first key gives the result its name, and a later one assigns to it. */
export function writeKeys(
    reading: Reading,
    frame: mut<Frame>,
    keys: List<Use>,
    at: uint32,
    found: ExpressionId | null,
): ExpressionId {
    design();
}
