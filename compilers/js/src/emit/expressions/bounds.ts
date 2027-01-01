import { nativeStep } from "../cleanup/groups.js";
import { signalFailed } from "@program/targets/control/bodies";
import { Read } from "@core/bodies/expressions";
import { protectedWork, complete, quiet } from "../cleanup/entries.js";
import { countOf } from "../values/slice.js";
import { type ExpressionId, binary } from "../frame/expression.js";
import { type borrow, Error, is, type mut } from "@platform/core";
import {
    BoundCheck,
    CopyValue,
    type Event,
    type Location,
    MeasuredLength,
    Proven,
    TestOnly,
    type Use,
} from "@program/targets/control/events";
import type { Fault } from "@types/domains/operators";
import type { ConstantId } from "@core/storage/constant";
import { BindingRef } from "@core/bodies/structure";
import { runtimeBounds } from "../../runtime/catalog.js";
import { operatorGreater, operatorGreaterEqual } from "../../tree/operator.js";
import { FaultSite, type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { coordinate } from "../values/place.js";

export function omitted(source: Source, check: BoundCheck): boolean {
    return is<Proven>(check.policy) || (is<TestOnly>(check.policy) && !source.layout.test);
}

function rooted(input: Location | ConstantId, home: BindingRef): boolean {
    if (!is<Location>(input)) {
        return false;
    }
    const root = input.root;
    return is<BindingRef>(root) && root.position === home.position;
}

export function checkReads(source: Source, event: Event, input: Use): boolean {
    const check: borrow<Fault | BoundCheck | null> = event.check;
    const home = input.save;
    if (home === null || !event.reachable || !is<BoundCheck>(check) || omitted(source, check)) {
        return false;
    }
    const length: borrow<Location | ConstantId | MeasuredLength> = check.length;
    return rooted(check.index, home) || (!is<MeasuredLength>(length) && rooted(length, home));
}

export function localIndex(frame: Frame, source: Source, event: Event, input: Use): boolean {
    const slot = input.save;
    if (
        slot !== null &&
        (!frame.homes.unnamed(slot) ||
            !source.body.binding(slot).mode.owned() ||
            source.ends(slot) ||
            frame.homes.key(slot) !== null)
    ) {
        return false;
    }
    if (!is<CopyValue>(input.access) || input.convert !== null || !quiet(frame, source, input.observe)) {
        return false;
    }
    const row = source.body.expression(input.expression);
    if (!is<Read>(row.kind) || (row.kind.acquire !== null && !quiet(frame, source, row.kind.acquire))) {
        return false;
    }
    const root = row.kind.root;
    if (!is<BindingRef>(root) || !frame.link.tree.isName(frame.homes.value(root))) {
        return false;
    }
    const check: borrow<Fault | BoundCheck | null> = event.check;
    return !is<BoundCheck>(check) || !is<MeasuredLength>(check.length) || quiet(frame, source, check.length.at);
}

export function checkBound(
    frame: mut<Frame>,
    source: Source,
    check: BoundCheck,
    event: Event,
    base: ExpressionId | null,
): void {
    if (omitted(source, check)) {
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
        complete(frame, source, check.length.at);
        length = size;
    } else {
        length = coordinate(frame, source, check.length);
    }
    frame.enter();
    const outside = binary(frame.link.tree, check.inclusive ? operatorGreater : operatorGreaterEqual, index, length);
    frame.fault(outside, runtimeBounds, new FaultSite("Index", source.body.site(event.point)));
    const checkItems = frame.leave();
    const body = frame.link.tree.block(checkItems);
    protectedWork(frame, source, body, event, null);
}
