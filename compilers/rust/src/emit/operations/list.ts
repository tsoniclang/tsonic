import type { Source } from "../frame/source.js";
import { IdList } from "@base/identity/list";
import { is, type mut } from "@platform/core";
import { type Split } from "@core/bodies/statements";
import { type BoundCheck, Proven, TestOnly, type Use } from "@program/targets/control/events";
import { type ExpressionId, type Frame } from "../frame/frame.js";
import { Builtin, type Expression, Address, TextValue } from "../../tree/expression.js";
import { Evaluate, Pair } from "../../tree/statement.js";
import { placeText } from "../frame/link.js";

export function bound(
    frame: mut<Frame>,
    page: Source,
    check: BoundCheck,
    index: ExpressionId,
    length: ExpressionId,
): void {
    if (is<Proven>(check.policy) || (is<TestOnly>(check.policy) && !page.layout.test)) {
        return;
    }
    const path = check.inclusive ? "tsonic_runtime::slice::split_check" : "tsonic_runtime::slice::check";
    const site = placeText(page.program, page.body.definition.site);
    let args = new IdList<Expression>();
    args.append(index);
    args.append(length);
    args.append(frame.expression(new TextValue(site, false)));
    const call = new Builtin(path, frame.tree.expressions.run(args), true);
    const result = frame.expression(call);
    frame.statement(new Evaluate(result));
}
export function sliceBase(frame: mut<Frame>, source: Use, value: ExpressionId): ExpressionId {
    if (frame.tree.isReference(value)) {
        return value;
    }
    return frame.expression(new Address(value, source.mode.mutable(), false));
}
export function split(frame: mut<Frame>, row: Split<Use>, source: ExpressionId, at: ExpressionId): Pair {
    let args = new IdList<Expression>();
    args.append(sliceBase(frame, row.source, source));
    args.append(at);
    const name = row.mode.mutable() ? "tsonic_runtime::slice::split_mut" : "tsonic_runtime::slice::split";
    const call = new Builtin(name, frame.tree.expressions.run(args), false);
    const value = frame.expression(call);
    return new Pair(frame.name(row.left), frame.name(row.right), value);
}
