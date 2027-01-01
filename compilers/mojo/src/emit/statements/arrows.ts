import { is, type borrow, Error, type mut } from "@platform/core";
import { type Declare } from "@core/bodies/statements";
import { FunctionValue, type ExpressionKind } from "@core/bodies/expressions";
import type { ClosureId } from "@core/storage/key";
import type { Invocation } from "@program/targets/control/bodies";
import type { Suspension, Use } from "@program/targets/control/events";
import { captureValues } from "../expressions/expression.js";
import { captureCount } from "../types/environment.js";
import { capturedOrigins } from "../expressions/origins.js";
import { makeEnvironment } from "../values/captures.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { settle } from "../expressions/places.js";

// An arrow whose every use is a direct call is its function and, for captures, the struct with them.
export function declareArrow(
    reading: Reading,
    frame: mut<Frame>,
    node: Declare<Use>,
    initial: Use,
    arrow: ClosureId,
): void {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(initial.expression).kind;
    if (!is<FunctionValue<Use>>(kind)) {
        throw new Error("A direct arrow without its function");
    }
    const values = captureValues(reading, frame, kind);
    if (captureCount(frame.link, arrow) !== 0) {
        const origins = capturedOrigins(reading, frame, kind);
        const environment = makeEnvironment(frame, arrow, values, origins);
        settle(reading, frame, node.binding, environment);
    }
}
