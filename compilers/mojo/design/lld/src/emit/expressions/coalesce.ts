/** [lld]
 * Owns: The left side of `??` where it is present.
 * Excludes: The test for presence, the fallback and the variable of the choice.
 */
import { design } from "../../../design.js";
import type { Coalesce } from "@core/bodies/expressions";
import type { ImplicitlyCopyable, mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";

/** [lld] How the left side comes: as a loan, as a value that moves, or in a home that gives it out once. */
export class LeftValue implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly read: boolean;
    readonly transfer: boolean;
    readonly kept: boolean;

    constructor(value: ExpressionId, read: boolean, transfer: boolean, kept: boolean) {
        design();
    }
}

/** [lld] The value in the type of the whole expression or of its only arm. A copy reads the arm without a second test: Optional[String](String(name.value())). */
export function presentLeft(
    reading: Reading,
    frame: mut<Frame>,
    node: Coalesce<Use>,
    target: TypeId,
    left: LeftValue,
): ExpressionId {
    design();
}
