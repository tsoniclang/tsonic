import { eventAt, handled, outcomesAt, written } from "../frame/events.js";
import { AsyncSequence, SequenceBody, Task, nativeSignal, signalFailed } from "@program/targets/control/bodies";
import { kindSlice } from "@types/domains/domains";
import type { ConstantId } from "@core/storage/constant";
import type { Fault } from "@types/domains/operators";
import { Address, Variable, Builtin, type Expression, Fallible, Method, TextValue } from "../../tree/expression.js";
import { Hold, Pair } from "../../tree/statement.js";
import { constant } from "../values/constant.js";
import { Forms } from "../types/typing.js";
import { discard, location, readAddress } from "../expressions/places.js";
import { depart } from "../cleanup/entries.js";
import { directFinish } from "../cleanup/route.js";
import type { Source } from "../frame/source.js";
import { IdList } from "@base/identity/list";
import { Error, type borrow, is, type mut } from "@platform/core";
import type { Split } from "@core/bodies/statements";
import {
    BoundCheck,
    type Event,
    Location,
    MeasuredLength,
    type Outcome,
    Path,
    Proven,
    Raise,
    TestOnly,
    type Use,
} from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { placeText } from "../frame/link.js";

export function selector(frame: mut<Frame>, page: Source, use: Use, event: Event, index: ExpressionId): ExpressionId {
    const check: borrow<Fault | BoundCheck | null> = event.check;
    const saved = use.save;
    const variable = frame.tree.expressionAt(index);
    if (
        saved === null ||
        !is<Variable>(variable) ||
        !variable.name.same(frame.name(saved)) ||
        (check !== null && (!is<BoundCheck>(check) || !is<Proven>(check.policy))) ||
        use.convert !== null
    ) {
        return index;
    }
    const slot = page.body.binding(saved);
    if (
        slot.mutable ||
        slot.storage.addressRequired ||
        slot.storage.captured ||
        slot.storage.escapes ||
        slot.storage.suspended ||
        slot.storage.requiresBacking ||
        slot.storage.conditional ||
        !page.program.types.kind(slot.type).numeric()
    ) {
        return index;
    }
    return frame.unhold(variable.name) ?? index;
}

export function bound(frame: mut<Frame>, page: Source, event: Event, base: ExpressionId): void {
    const check: borrow<Fault | BoundCheck | null> = event.check;
    if (!event.reachable || !is<BoundCheck>(check)) {
        return;
    }
    if (is<Proven>(check.policy) || (is<TestOnly>(check.policy) && !page.layout.test)) {
        const answers = outcomesAt(page.body, event, frame.context);
        written(frame, page, event, signalFailed, answers.failed);
        return;
    }
    const forms = new Forms(page.program, page.layout);
    const key: borrow<Location | ConstantId> = check.index;
    const index = is<Location>(key) ? location(frame, page, key) : constant(frame.tree, forms, key);
    const limit: borrow<Location | ConstantId | MeasuredLength> = check.length;
    let length: ExpressionId | null = null;
    if (is<MeasuredLength>(limit)) {
        let sizes = new IdList<Expression>();
        sizes.append(frame.expression(new Method(base, "len")));
        const inputs = frame.tree.expressions.run(sizes);
        const count = frame.expression(new Builtin("tsonic_runtime::list::count", inputs, false));
        const home = frame.name(limit.binding);
        frame.statement(new Hold(home, count));
        length = frame.local(limit.binding);
    } else if (is<Location>(limit)) {
        length = location(frame, page, limit);
    } else {
        length = constant(frame.tree, forms, limit);
    }
    const measured = length;
    if (index === null || measured === null) {
        throw new Error("Missing Rust bound operand");
    }
    const path = check.inclusive ? "tsonic_runtime::slice::split_check" : "tsonic_runtime::slice::check";
    let args = new IdList<Expression>();
    args.append(index);
    args.append(measured);
    args.append(frame.expression(new TextValue(placeText(page.program, event.site), false)));
    const call = new Builtin(path, frame.tree.expressions.run(args), true);
    const value = frame.expression(call);
    const outcome: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).failed;
    if (
        is<Path>(outcome) &&
        is<Raise>(outcome.transfer.pending.reason) &&
        directFinish(page, outcome.transfer) &&
        !is<Task | SequenceBody | AsyncSequence>(page.body.form)
    ) {
        handled(frame, page, event, signalFailed, nativeSignal);
    } else {
        written(frame, page, event, signalFailed, outcome);
    }
    if (
        is<Path>(outcome) &&
        (!is<Raise>(outcome.transfer.pending.reason) ||
            !directFinish(page, outcome.transfer) ||
            is<Task | SequenceBody | AsyncSequence>(page.body.form))
    ) {
        frame.begin();
        depart(frame, page, outcome.transfer, null, null);
        const failed = frame.end();
        const result = frame.expression(new Fallible(value, failed, true));
        discard(frame, result);
        return;
    }
    discard(frame, value);
}
export function split(frame: mut<Frame>, page: Source, row: Split<Use>, source: ExpressionId, at: ExpressionId): Pair {
    let args = new IdList<Expression>();
    const type = page.body.expression(row.source.expression).type;
    const direct = page.program.types.kind(type).same(kindSlice) || readAddress(frame, page, row.source, source);
    args.append(direct ? source : frame.expression(new Address(source, row.source.mode.mutable(), false)));
    args.append(at);
    const event = eventAt(page.body, row.begin);
    args.append(frame.expression(new TextValue(placeText(page.program, event.site), false)));
    const name = row.mode.mutable() ? "tsonic_runtime::slice::split_mut" : "tsonic_runtime::slice::split";
    const outcome: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).failed;
    if (
        is<Path>(outcome) &&
        is<Raise>(outcome.transfer.pending.reason) &&
        directFinish(page, outcome.transfer) &&
        !is<Task | SequenceBody | AsyncSequence>(page.body.form)
    ) {
        handled(frame, page, event, signalFailed, nativeSignal);
    } else {
        written(frame, page, event, signalFailed, outcome);
    }
    const call = new Builtin(name, frame.tree.expressions.run(args), is<Path>(outcome));
    const value = frame.expression(call);
    let result = value;
    if (!is<Path>(outcome)) {
        result = frame.expression(new Method(value, "unwrap"));
    } else if (
        !is<Raise>(outcome.transfer.pending.reason) ||
        !directFinish(page, outcome.transfer) ||
        is<Task | SequenceBody | AsyncSequence>(page.body.form)
    ) {
        frame.begin();
        depart(frame, page, outcome.transfer, null, null);
        const failed = frame.end();
        result = frame.expression(new Fallible(value, failed, false));
    }
    return new Pair(frame.name(row.left), frame.name(row.right), result);
}
