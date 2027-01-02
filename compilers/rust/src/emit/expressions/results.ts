import { baseSubject } from "@program/targets/needs/need";
import { readAddress, save, placeReference } from "./places.js";
import { concat } from "../../platform/format.js";
import { Read, type Cast, type Scalar } from "@core/bodies/expressions";
import type { PublishedExpression, Calculation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import { Id } from "@base/identity/id";
import { opShiftRightUnsigned } from "@syntax/tokens/operators";
import { scalarName, readSubject } from "../types/generic.js";
import { numericRule, arithmetic, checked, convert, logicalRight, single } from "../values/number.js";
import { widen } from "../values/union.js";
import { view } from "../values/view.js";
import {
    AsyncSequence,
    SequenceBody,
    Task,
    nativeSignal,
    signalFailed,
    signalReplacement,
    writtenSignal,
} from "@program/targets/control/bodies";
import { type Departure, type Outcome, Path, Raise } from "@program/targets/control/events";
import { Error, type borrow, is, type mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { rustConjunction, rustDisjunction } from "../../tree/operator.js";
import {
    Binary,
    Method,
    Negated,
    IfValue,
    Excluded,
    Fallible,
    Indirect,
    Instruction,
    TailValue,
    Truth,
    Builtin,
    type Expression,
} from "../../tree/expression.js";
import { Growth } from "../../tree/instruction.js";
import { Evaluate, Hold } from "../../tree/statement.js";
import { BindingRef, samePoint, type Point, StatementRef } from "@core/bodies/structure";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { entryBlock } from "../cleanup/entries.js";
import { RangeCall } from "../cleanup/input.js";
import type { Source } from "../frame/source.js";
import { splitSignal } from "../cleanup/entries.js";
import { continues, directFinish } from "../cleanup/route.js";
import { depart, proceed } from "../cleanup/entries.js";
import { separate } from "./separate.js";
import { eventAt, handled, nativeReplacement, outcomesAt, written } from "../frame/events.js";
import { IdList } from "@base/identity/list";

// The value of an expression and the exits that its last operation takes.
export function afterValue(frame: mut<Frame>, page: Source, value: ExpressionId, at: Point | null): ExpressionId {
    if (at === null) {
        return value;
    }
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        return value;
    }
    const given = separate(frame, page, event, value) ?? value;
    const answers = outcomesAt(page.body, event, frame.context);
    if (!answers.completesReceiver && continues(frame, page, event)) {
        proceed(frame, page, at);
        return given;
    }
    const name = frame.fresh();
    frame.statement(new Hold(name, given));
    proceed(frame, page, at);
    return frame.tree.read(name);
}

// The type that the operation at this point gives. A statement gives none.
function resultType(page: Source, at: Point): TypeId | null {
    const node = at.node;
    return is<StatementRef>(node) ? null : page.body.expression(node).type;
}

export function checkedValue(
    frame: mut<Frame>,
    page: Source,
    at: Point,
    value: ExpressionId,
    unit: boolean,
): ExpressionId | null {
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        return value;
    }
    let delivered = value;
    const outcomes = outcomesAt(page.body, event, frame.context);
    const replacement = outcomes.replacement;
    const outcome: borrow<Outcome | null> = outcomes.failed;
    if (replacement !== null && !nativeReplacement(frame, page, event)) {
        if (is<Path>(outcome)) {
            const op = frame.tree.expressionAt(delivered);
            if (!is<Instruction>(op)) {
                throw new Error("Missing Rust range instruction");
            }
            const original = op.growth;
            if (original === null || !original.fails) {
                throw new Error("Missing Rust growth failure");
            }
            frame.begin();
            if (!splitSignal(frame, page, event, signalFailed, null)) {
                depart(frame, page, outcome.transfer, null, null);
                written(frame, page, event, signalFailed, outcome);
            }
            const failed = frame.end();
            const growth = new Growth(original.routine, original.fails, original.executor, failed);
            delivered = frame.expression(new Instruction(op.operation, op.inputs, op.element, growth));
        } else {
            written(frame, page, event, signalFailed, outcome);
        }
        const range = new RangeCall(event.point, delivered);
        if (!splitSignal(frame, page, event, signalReplacement, range)) {
            entryBlock(frame, page, replacement, range);
            handled(frame, page, event, signalReplacement, writtenSignal);
        }
        return null;
    }
    if (!is<Path>(outcome)) {
        written(frame, page, event, signalFailed, outcome);
        return delivered;
    }
    // A total indirect call already yields a value, even when its pointer
    // also admits fallible suppliers and the call discharges that result.
    const supplied = frame.tree.expressionAt(delivered);
    if (is<Indirect>(supplied) && !(supplied.fails ?? false)) {
        handled(frame, page, event, signalFailed, nativeSignal);
        return delivered;
    }
    const exit: borrow<Departure> = outcome.transfer;
    if (
        !frame.insideFinalizer &&
        is<Raise>(exit.pending.reason) &&
        directFinish(page, exit) &&
        !is<Task | SequenceBody | AsyncSequence>(page.body.form)
    ) {
        handled(frame, page, event, signalFailed, nativeSignal);
        return delivered;
    }
    const type = unit ? null : resultType(page, at);
    const label = type !== null && page.layout.outlivesArm(type) ? frame.fresh().position : null;
    if (label !== null) {
        frame.openLabel();
    }
    frame.begin();
    if (!splitSignal(frame, page, event, signalFailed, null)) {
        depart(frame, page, exit, null, null);
        handled(frame, page, event, signalFailed, writtenSignal);
    }
    const failed = frame.end();
    if (label !== null) {
        frame.closeLabel();
    }
    let result = new Fallible(delivered, failed, unit);
    result.label = label;
    return frame.expression(result);
}

// The parts after one that never arrives have no value and no statement.
export function neverBuilt(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    frame.statement(new Evaluate(value));
    return frame.expression(new Excluded());
}

export function decisiveArm(frame: mut<Frame>, page: Source, value: boolean, install: Point | null): ExpressionId {
    frame.begin();
    const literal = frame.expression(new Truth(value));
    const result = afterValue(frame, page, literal, install);
    const block = frame.end();
    return block.count === 0 ? result : frame.expression(new TailValue(block, result));
}

export function shortCircuit(
    frame: mut<Frame>,
    test: ExpressionId,
    yes: ExpressionId,
    no: ExpressionId,
    decisive: boolean,
): ExpressionId {
    const skipped = frame.tree.expressionAt(decisive ? yes : no);
    if (
        is<Truth>(skipped) &&
        skipped.value === decisive &&
        frame.tree.checkedPayload(test) === null &&
        frame.tree.chain(test) === null
    ) {
        const op = decisive ? rustDisjunction : rustConjunction;
        return frame.expression(new Binary(test, op, decisive ? no : yes));
    }
    return frame.expression(new IfValue(test, yes, no));
}

export function sameObject(frame: mut<Frame>, left: ExpressionId, right: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(left);
    inputs.append(right);
    const run = frame.tree.expressions.run(inputs);
    return frame.expression(new Builtin("core::ptr::eq", run, false));
}

export function castResult(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    node: Cast<Use>,
    value: ExpressionId,
): ExpressionId | null {
    const numeric = node.numeric;
    if (numeric !== null) {
        const at = node.value.handoff;
        const event = eventAt(page.body, at);
        const checked = event.reachable && event.check !== null;
        const result = convert(frame.tree, numeric, value, checked);
        return result === null ? null : checkedValue(frame, page, at, result, false);
    }
    if (node.delivery !== null) {
        return view(frame, page, node, value);
    }
    return widen(frame, page, node, value, use);
}

// Rust borrows both sides of a relation. Borrow the owner's read view when
// one side is a stored key. A read parameter already denotes that view.
export function readOperand(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    const input = page.body.expression(use.expression);
    const view = readSubject(page, input.type);
    const kind: borrow<PublishedExpression> = input.kind;
    if (view === null || (is<Read>(kind) && is<BindingRef>(kind.root) && page.body.binding(kind.root).mode.read())) {
        return value;
    }
    let args = new IdList<Expression>();
    args.append(placeReference(frame, value, false));
    const path = concat("std::borrow::Borrow::<", concat(view.name, ">::borrow"));
    const inputs = frame.tree.expressions.run(args);
    const loan = frame.expression(new Builtin(path, inputs, false));
    return frame.tree.dereference(loan);
}

export function readProjection(page: Source, use: Use, node: Cast<Use>): boolean {
    if (!use.mode.read() || node.numeric !== null || node.delivery !== null) {
        return false;
    }
    const subject = baseSubject(page.program, page.body.expression(use.expression).type);
    return subject !== null && subject.same(page.body.expression(node.value.expression).type);
}

export function observeComparison(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    const saved = use.save;
    proceed(frame, page, use.observe);
    let place = readAddress(frame, page, use, value) ? frame.tree.dereference(value) : value;
    if (saved !== null) {
        // A module item is stable across the other operand. Store its address
        // rather than attempting to move a non-Copy value out of a static.
        const loan = placeReference(frame, place, false);
        const staged = save(frame, page, saved, loan);
        place = frame.tree.dereference(staged);
    }
    if (!samePoint(use.observe, use.handoff)) {
        proceed(frame, page, use.handoff);
    }
    return place;
}

export function calculation(
    frame: mut<Frame>,
    page: Source,
    node: Calculation,
    left: ExpressionId,
    right: ExpressionId | null,
): ExpressionId | null {
    const input: borrow<Use | null> = node.right;
    const form = node.operation.form;
    const other = is<Id<TypeRow>>(form) ? form : input === null ? null : page.body.expression(input.expression).type;
    const name = other === null ? null : scalarName(page, other);
    const rule = numericRule(form, scalarName(page, node.operation.type), name);
    const binary = rule.binary;
    if (binary !== null) {
        if (right === null) {
            throw new Error("Binary calculation lost its right operand");
        }
        return frame.expression(new Binary(left, binary, right));
    }
    const method = rule.method;
    if (method === null) {
        return rule.bound === null ? left : frame.expression(new Negated(left));
    }
    let inputs = new IdList<Expression>();
    inputs.append(left);
    if (right !== null) {
        inputs.append(right);
    }
    const run = frame.tree.expressions.run(inputs);
    const event = eventAt(page.body, node.compute);
    // An open calculation can acquire a failure departure from the
    // joined operation even when it has no concrete fault descriptor.
    const failure: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).failed;
    const fails = event.reachable && (event.check !== null || is<Path>(failure));
    if (fails && !rule.checked) {
        throw new Error("A fallible calculation selected a total operation");
    }
    const value = frame.expression(new Builtin(method, run, fails));
    if (fails) {
        return checkedValue(frame, page, node.compute, value, false);
    }
    if (event.reachable && failure !== null) {
        written(frame, page, event, signalFailed, failure);
    }
    return rule.checked ? frame.expression(new Method(value, "unwrap")) : value;
}

export function scalarResult(
    frame: mut<Frame>,
    page: Source,
    node: Scalar<Use>,
    left: ExpressionId,
    right: ExpressionId | null,
): ExpressionId | null {
    if (right === null) {
        return single(frame.tree, node.operation, left);
    }
    const computation = eventAt(page.body, node.compute);
    if (computation.reachable && computation.check !== null) {
        const result = checked(frame.tree, node.operation, left, right);
        if (result !== null) {
            return checkedValue(frame, page, node.compute, result, false);
        }
    }
    if (node.operation.operator.same(opShiftRightUnsigned)) {
        return logicalRight(frame.tree, node.operation, left, right);
    }
    const op = arithmetic(node.operation);
    return op === null ? null : frame.expression(new Binary(left, op, right));
}
