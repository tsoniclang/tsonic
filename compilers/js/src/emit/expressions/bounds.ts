import { is, type mut } from "@platform/core";
import { type BoundCheck, Proven, TestOnly } from "@program/targets/control/events";
import type { SourceSite } from "@program/rows/program";
import { runtimeBounds } from "../../runtime/catalog.js";
import { operatorGreater, operatorGreaterEqual } from "../../tree/operator.js";
import { binary } from "../frame/expression.js";
import { FaultSite, type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { coordinate } from "../values/place.js";

export function checkBound(frame: mut<Frame>, source: Source, check: BoundCheck, site: SourceSite): void {
    if (is<Proven>(check.policy) || (is<TestOnly>(check.policy) && !source.layout.test)) {
        return;
    }
    const index = coordinate(frame, source, check.index);
    const length = coordinate(frame, source, check.length);
    const outside = binary(frame.link.tree, check.inclusive ? operatorGreater : operatorGreaterEqual, index, length);
    frame.fault(outside, runtimeBounds, new FaultSite("Index", site));
}
