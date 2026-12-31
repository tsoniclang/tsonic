import { eventAt } from "../frame/events.js";
import type { SourceSite } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Reading } from "../frame/source.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Use } from "@program/targets/control/events";
import { settle } from "../expressions/places.js";
import type { Split } from "@core/bodies/statements";
import type { mut } from "@platform/core";
import { runtimeFirstpart, runtimePartbounds, runtimeSafepart } from "../../runtime/catalog.js";
import { temporary } from "../../tree/binding.js";
import { Inferred } from "../../tree/statement.js";
import { type ExpressionId, member, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { runtimeCall2, runtimeCall3 } from "./apply.js";
import { deviceResult } from "./numeric.js";
import { counted, viewed } from "./view.js";

// Keep the span once, with its original access. Only the count and
// endpoints enter the check. Both endpoints are zero on failure.
function keepView(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    const binding = frame.link.tree.bindings.add(temporary("view", 1));
    frame.statement(new Inferred(binding, value, false));
    return reference(frame.link.tree, binding);
}

export function devicePart(
    frame: mut<Frame>,
    type: TypeId,
    values: IdList<Expression>,
    site: SourceSite,
): ExpressionId {
    const place = values.at(0);
    const start = values.at(1);
    const end = values.count() === 2 ? null : values.at(2);
    const both = viewed(frame.link, type, place);
    const view = keepView(frame, both);
    const count = counted(frame.link, view);
    const check = runtimeCall3(frame.link, runtimePartbounds, start, end === null ? count : end, count);
    const range = deviceResult(frame, site, check, 1);
    return runtimeCall2(frame.link, runtimeSafepart, view, range);
}

// The same check on [at, count) makes *both* halves empty on failure.
export function deviceSplit(
    reading: Reading,
    frame: mut<Frame>,
    node: Split<Use>,
    source: ExpressionId,
    at: ExpressionId,
): void {
    const type = reading.body.expression(node.source.expression).type;
    const value = source;
    const both = viewed(frame.link, type, value);
    const view = keepView(frame, both);
    const count = counted(frame.link, view);
    const check = runtimeCall3(frame.link, runtimePartbounds, at, count, count);
    const site = eventAt(reading.body, node.begin).site;
    const range = deviceResult(frame, site, check, 1);
    const start = member(frame.link.tree, range, "start");
    const low = runtimeCall2(frame.link, runtimeFirstpart, view, start);
    settle(reading, frame, node.left, low);
    const high = runtimeCall2(frame.link, runtimeSafepart, view, range);
    settle(reading, frame, node.right, high);
}
