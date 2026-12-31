import type { ExpressionRef } from "@core/bodies/structure";
import { eventAt, handled, outcomesAt, written } from "../frame/events.js";
import { AsyncSequence, SequenceBody, Task, nativeSignal, signalFailed } from "@program/targets/control/bodies";
import type { Projection, Field, SharedField, ArmValue, ThroughLoan } from "@core/bodies/expressions";
import { Element } from "@core/bodies/expressions";
import { afterValue, checkedValue } from "../expressions/results.js";
import { proceed } from "../cleanup/entries.js";
import { kindArray, kindSlice } from "@types/domains/domains";
import type { ConstantId } from "@core/storage/constant";
import type { Fault } from "@types/domains/operators";
import { Address, Variable, Builtin, type Expression, Fallible, Method } from "../../tree/expression.js";
import { Hold, Pair } from "../../tree/statement.js";
import { constant } from "../values/constant.js";
import { Forms } from "../types/typing.js";
import { discard, indexedPlace, location, readAddress, sharedReference } from "../expressions/places.js";
import { depart } from "../cleanup/entries.js";
import { directFinish } from "../cleanup/route.js";
import type { Source } from "../frame/source.js";
import { IdList } from "@base/identity/list";
import { Error, type borrow, is, type mut } from "@platform/core";
import type { Split } from "@core/bodies/statements";
import {
    BoundCheck,
    CopyValue,
    SelectOnly,
    Lend,
    Immediate,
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

function selector(frame: mut<Frame>, page: Source, use: Use, index: ExpressionId): ExpressionId {
    const saved = use.save;
    const variable = frame.tree.expressionAt(index);
    if (saved === null || !is<Variable>(variable) || !variable.name.same(frame.name(saved)) || use.convert !== null) {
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
    return frame.unhold(variable.name, true) ?? index;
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
    let measured: ExpressionId | null;
    if (is<MeasuredLength>(limit)) {
        let sizes = new IdList<Expression>();
        sizes.append(frame.expression(new Method(base, "len")));
        const inputs = frame.tree.expressions.run(sizes);
        const count = frame.expression(new Builtin("tsonic_runtime::list::count", inputs, false));
        const home = frame.name(limit.binding);
        frame.statement(new Hold(home, count));
        measured = frame.local(limit.binding);
    } else if (is<Location>(limit)) {
        measured = location(frame, page, limit);
    } else {
        measured = constant(frame.tree, forms, limit);
    }
    if (index === null || measured === null) {
        throw new Error("Missing Rust bound operand");
    }
    const path = check.inclusive ? "tsonic_runtime::slice::split_check" : "tsonic_runtime::slice::check";
    let args = new IdList<Expression>();
    args.append(index);
    args.append(measured);
    let call = new Builtin(path, frame.tree.expressions.run(args), true);
    call.typedIntegers = true;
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
    let call = new Builtin(name, frame.tree.expressions.run(args), is<Path>(outcome));
    call.typedIntegers = true;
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

export class ElementOperands {
    readonly base: ExpressionId;
    readonly index: ExpressionId;
    constructor(base: ExpressionId, index: ExpressionId) {
        this.base = base;
        this.index = index;
    }
}

export function element(
    frame: mut<Frame>,
    page: Source,
    node: Projection<Use>,
    use: Use,
    operands: ElementOperands,
): ExpressionId {
    const part: borrow<Element<Use> | Field | SharedField | ArmValue | ThroughLoan> = node.part;
    if (!is<Element<Use>>(part)) {
        throw new Error("Missing element projection");
    }
    const type = page.body.expression(node.base.expression).type;
    const fixed = page.program.types.kind(type).same(kindArray);
    const event = eventAt(page.body, part.bounds);
    const check: borrow<Fault | BoundCheck | null> = event.check;
    const direct = immediateRead(frame, use);
    const base = operands.base;
    if (
        direct &&
        event.reachable &&
        is<BoundCheck>(check) &&
        !check.inclusive &&
        is<MeasuredLength>(check.length) &&
        !is<Proven>(check.policy) &&
        (!is<TestOnly>(check.policy) || page.layout.test)
    ) {
        const index = selector(frame, page, part.selector, operands.index);
        const lent = page.program.types.kind(type).same(kindSlice) || readAddress(frame, page, node.base, base);
        let args = new IdList<Expression>();
        args.append(lent ? base : sharedReference(frame, base));
        args.append(index);
        let call = new Builtin("tsonic_runtime::slice::at", frame.tree.expressions.run(args), true);
        call.typedIntegers = true;
        call.convertFailure = true;
        const value = frame.expression(call);
        const checked = checkedValue(frame, page, part.bounds, value, false);
        if (checked === null) {
            throw new Error("Element read without an address");
        }
        const address = afterValue(frame, page, checked, part.bounds);
        frame.tree.referenceResult(address);
        return frame.tree.loanPlace(address);
    }
    bound(frame, page, event, base);
    proceed(frame, page, part.bounds);
    const fold = direct && (check === null || (is<BoundCheck>(check) && is<Proven>(check.policy)));
    const index = fold ? selector(frame, page, part.selector, operands.index) : operands.index;
    return indexedPlace(frame, base, index, fixed);
}

function immediateRead(frame: Frame, use: Use): boolean {
    if (is<CopyValue>(use.access)) {
        return true;
    }
    if (!use.mode.read()) {
        return false;
    }
    if (is<Lend>(use.access)) {
        return is<Immediate>(use.activation);
    }
    const base = frame.readBase;
    return (
        base !== null &&
        base.position === use.expression.position &&
        is<SelectOnly>(use.access) &&
        use.save === null &&
        use.convert === null &&
        use.separated === null
    );
}

export function readBase(frame: Frame, node: Projection<Use>, use: Use): ExpressionRef | null {
    return is<Field>(node.part) && immediateRead(frame, use) ? node.base.expression : null;
}
