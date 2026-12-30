import type { Point } from "@core/bodies/structure";
import type { Fault } from "@types/domains/operators";
import { eventAt } from "../frame/events.js";
import { declare } from "../frame/declarations.js";
import { nativeStep } from "../cleanup/groups.js";
import { signalFailed } from "@program/targets/control/bodies";
import { protectedWork, complete } from "../cleanup/entries.js";
import { countOf } from "../values/slice.js";
import { type ExpressionId, binary } from "../frame/expression.js";
import { Stored } from "../frame/address.js";
import { Error, type borrow, is, type mut } from "@platform/core";
import { BoundCheck, type Event, MeasuredLength, Proven, TestOnly } from "@program/targets/control/events";
import { runtimeBounds } from "../../runtime/catalog.js";
import { operatorGreater, operatorGreaterEqual } from "../../tree/operator.js";
import { FaultSite, type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { coordinate } from "../values/place.js";

export function checkBound(
    frame: mut<Frame>,
    source: Source,
    check: BoundCheck,
    event: Event,
    base: ExpressionId | null,
): void {
    if (is<Proven>(check.policy) || (is<TestOnly>(check.policy) && !source.layout.test)) {
        nativeStep(frame, source, event, signalFailed);
        return;
    }
    const index = coordinate(frame, source, check.index);
    let length: ExpressionId;
    if (is<MeasuredLength>(check.length)) {
        if (base === null) {
            throw new Error("Measured bound needs its evaluated collection");
        }
        const type = source.body.expression(check.length.base).type;
        const size = countOf(frame, source, type, base);
        declare(frame, source, check.length.binding, new Stored(size, null));
        complete(frame, source, check.length.at);
        length = frame.homes.value(check.length.binding);
    } else {
        length = coordinate(frame, source, check.length);
    }
    frame.enter();
    const outside = binary(frame.link.tree, check.inclusive ? operatorGreater : operatorGreaterEqual, index, length);
    frame.fault(outside, runtimeBounds, new FaultSite("Index", event.site));
    const checkItems = frame.leave();
    const body = frame.link.tree.block(checkItems);
    protectedWork(frame, source, body, event, null);
}

export function bounds(frame: mut<Frame>, source: Source, point: Point, base: ExpressionId | null): void {
    const event = eventAt(source.body, point);
    const check: borrow<Fault | BoundCheck | null> = event.check;
    if (event.reachable && is<BoundCheck>(check)) {
        checkBound(frame, source, check, event, base);
    }
}
