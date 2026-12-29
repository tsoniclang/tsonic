import { is, type mut } from "@platform/core";
import type { ConstantId } from "@core/storage/constant";
import { type BoundCheck, Location, Proven, TestOnly } from "@program/targets/control/events";
import type { SourceSite } from "@program/rows/program";
import { runtimeBounds } from "../../runtime/catalog.js";
import { operatorGreater, operatorGreaterEqual } from "../../tree/operator.js";
import { binary, type ExpressionId } from "../frame/expression.js";
import { FaultSite, type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { constantValue } from "../values/constant.js";
import { content, placeAddress } from "../values/place.js";

export function coordinate(frame: mut<Frame>, source: Source, input: Location | ConstantId): ExpressionId {
    if (is<Location>(input)) {
        const address = placeAddress(frame, source, input);
        return content(frame.link.tree, address);
    }
    return constantValue(frame.link, source.program, source.layout, input);
}

export function checkBound(frame: mut<Frame>, source: Source, check: BoundCheck, site: SourceSite): void {
    if (is<Proven>(check.policy) || (is<TestOnly>(check.policy) && !source.layout.test)) {
        return;
    }
    const index = coordinate(frame, source, check.index);
    const length = coordinate(frame, source, check.length);
    const outside = binary(frame.link.tree, check.inclusive ? operatorGreater : operatorGreaterEqual, index, length);
    frame.fault(outside, runtimeBounds, new FaultSite("Index", site));
}
