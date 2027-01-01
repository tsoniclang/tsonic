/** [lld] Decide the right to transfer the original union from the access of the source. An owned copy of a proven subset may read a whole union even when some excluded alternative is move-only. */
/** [lld] Read a kept constant by calling its declaring accessor. Pass a literal's site to its backing when needed. */
/** [lld] When a single selected optional field must leave a record that remains whole, use the native empty shell operation instead of a partial move from the record. */
/** [lld] Select a nested field from its own home if its parent has been split. A move with an owned field path opens the necessary intermediate records once, from the outside in. */
/** [lld] A permanent move from a saved expression result splits its owned record after evaluating the base and before selecting its field. Use the same field homes as for a named local. Keep field reads and refilled places intact. */
/** [lld] Include the frame representation in the decision whether the value is a fresh owner. */
/** [lld] For a zero-filled value preserve its original type when a host parameter is in scope. */
/** [lld] For a narrowing of an implicitly copied read, select the arm through a read even when the place stores an owner. Copy the selected result, without taking the place. */
/** [lld]
 * Owns: The value of an expression whose operands are already written.
 * Excludes: The order and the writing of the operands.
 */

import type { CapturedOrigins } from "../types/receiver.js";
import { design } from "../../../design.js";
import { Literal, Read, Fill } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { Projection, Call } from "@core/bodies/expressions";
import { IdList } from "@base/identity/list";
import { type Expression } from "../../tree/expression.js";
import { type Invocation } from "@program/targets/control/bodies";

/** [lld] A constant as a value, or the place of a constant for a reader. */
export function writeLiteral(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Literal,
    use: Use | null,
): ExpressionId | null {
    design();
}

/** [lld] The local, the capture or the constant of the module behind a name. */
export function writeRead(frame: mut<Frame>, id: ExpressionRef, node: Read, use: Use | null): ExpressionId | null {
    design();
}

/** [lld] A field, a shared field or an arm of a value that is already written. An element has its own operand and stays with the writer of the expression. */
export function projected(
    reading: Reading,
    frame: mut<Frame>,
    node: Projection<Use>,
    base: ExpressionId,
    use: Use | null,
): ExpressionId {
    design();
}

/** [lld] A converted value. A number uses the selected conversion, a function or an interface its delivery, and a union its arms. */
export function castValue(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    given: ExpressionId,
    use: Use | null,
): ExpressionId {
    design();
}

/** [lld] The arithmetic of operands that are already written, with the selected check. */
export function scalarValue(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    left: ExpressionId,
    right: ExpressionId | null,
): ExpressionId {
    design();
}

/** [lld] Use the written captures in order. In a device body, construct the selected Expression.deviceLayout with the prepared operands. The empty environment remains a false bit. Host functions retain their selected representation. */
export function functionValue(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    values: IdList<Expression>,
    origins: CapturedOrigins,
): ExpressionId {
    design();
}

/** [lld] Whether nobody else holds the value of an operand. */
export function computedValue(reading: Reading, frame: Frame, use: Use): boolean {
    design();
}

/** [lld] An array with one repeated constant. */
export function writeFill(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Fill): ExpressionId | null {
    design();
}
