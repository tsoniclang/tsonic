/** [lld] A changing return derives the explicit origin from the checked root's native binding. Require mutable access and one projection as the sole runtime argument to withinmut. */
/** [lld] Use within only for a read returned through a stable projection of the owner in the selected result binding. Require that exact owner at the root of the selected path before writing the call. */
/** [lld] Lend the place for a whole result. Never first turn it into an arm view. */
/** [lld]
 * Owns: Loop tests, returns, throws, jumps and the close of a sequence body.
 * Excludes: The order of ends on an exit, which the cleanup entries supply.
 */

import { design } from "../../../design.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Point, StatementRef } from "@core/bodies/structure";
import { ReturnValue, ThrowValue, BreakLoop, ContinueLoop, CloseBody } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import { ReturnSlot, type Frame } from "../frame/frame.js";
import { type mut, is } from "@platform/core";
import type { Reading } from "../frame/source.js";
import { leaving } from "./exits.js";
import { deliveredType } from "../expressions/places.js";

/** [lld] Deliver the false outcome to the selected loop leave. A direct native break suffices when there is no checked transfer. Read Loop.exhausted for pre-test, post-test and stepped loops. Only a tested loop has this point. Read its event and current left outcome directly. Follow a Path through its departure, account for Impossible, and use a native break for a local false exit. Never search neighboring phases for that exit. Record both selected test outcomes at each native loop test and retain a work-free left transfer as an explicit obligation. Write the exit of a loop test: test, run the ends of the leaving way, leave. An operand that both ways end stands in a KeepMaybe and its end asks whether a value is there. Complete the decision of the test after the exit. With `condition` the test of a native while is wanted: when neither the test nor its exit needs a statement of its own, nothing is written and the condition is the result. In every other case the test is written and the result is null. */
export function testLoop(
    reading: Reading,
    frame: mut<Frame>,
    test: Use,
    exhausted: Point | null,
    condition: boolean,
): ExpressionId | null {
    design();
}

/** [lld] For a synchronous try ending in a reachable scalar return and a finalizer but no live catch, reserve one native result local. The native compiler can crash when a finally containing a Never call encloses an early return. Save the value at its selected arrival, then return after normal completion of finally. A stopping operand produces no value. */
export function returnSlot(
    reading: Reading,
    frame: mut<Frame>,
    id: StatementRef,
    body: StatementRef,
): ReturnSlot | null {
    design();
}

/** [lld] A stopped operand, including a stopped typed prefix, transfers at its own operation and produces no return. A void operand evaluates before a payload-free return. Observe and hand off the optional value. Retain the pending result until its delivered arrival or its residual end. An ordinary value entering a wider sum result uses the selected result carrier before the payload is saved. Never wrap a step value in the activation type. For ordinary results convert the deliveredType to the selected output type once. An arm already stored in a sum must not be wrapped again. */
export function writeReturnValue(reading: Reading, frame: mut<Frame>, id: StatementRef, node: ReturnValue<Use>): void {
    design();
}

/** [lld] Move the original Failure through the indicated scopes and handler, preserving its site and claim. */
export function writeThrowValue(reading: Reading, frame: mut<Frame>, id: StatementRef, node: ThrowValue<Use>): void {
    design();
}

/** [lld] Leave for the selected loop destination after the ordered departure. Carry a native flag only for an intervening loop. */
export function writeBreakLoop(reading: Reading, frame: mut<Frame>, id: StatementRef, node: BreakLoop): void {
    design();
}

/** [lld] Use the target loop's specified continuation, including an outer step, post-test or next request. */
export function writeContinueLoop(reading: Reading, frame: mut<Frame>, id: StatementRef, node: ContinueLoop): void {
    design();
}

/** [lld] Finish a close through its active context and release only the values still held. */
export function writeCloseBody(reading: Reading, frame: mut<Frame>, id: StatementRef, node: CloseBody): void {
    design();
}
