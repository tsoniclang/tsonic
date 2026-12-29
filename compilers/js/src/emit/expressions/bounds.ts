import { declare } from "../frame/bindings.js";
import { complete } from "../cleanup/entries.js";
import { countOf } from "../values/slice.js";
import type { ExpressionId } from "../frame/expression.js";
import { Stored } from "../values/place.js";
import { Error, is, type mut } from "@platform/core";
import { type BoundCheck, MeasuredLength, Proven, TestOnly } from "@program/targets/control/events";
import type { SourceSite } from "@program/rows/program";
import { runtimeBounds } from "../../runtime/catalog.js";
import { operatorGreater, operatorGreaterEqual } from "../../tree/operator.js";
import { binary } from "../frame/expression.js";
import { FaultSite, type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { coordinate } from "../values/place.js";

export function checkBound(
    frame: mut<Frame>,
    source: Source,
    check: BoundCheck,
    site: SourceSite,
    base: ExpressionId | null,
): void {
    if (is<Proven>(check.policy) || (is<TestOnly>(check.policy) && !source.layout.test)) {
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
    const outside = binary(frame.link.tree, check.inclusive ? operatorGreater : operatorGreaterEqual, index, length);
    frame.fault(outside, runtimeBounds, new FaultSite("Index", site));
}
