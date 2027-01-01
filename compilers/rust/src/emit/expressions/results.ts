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
    IfValue,
    Excluded,
    Fallible,
    Instruction,
    TailValue,
    Truth,
    Builtin,
    type Expression,
} from "../../tree/expression.js";
import { Growth } from "../../tree/instruction.js";
import { Evaluate, Hold } from "../../tree/statement.js";
import { type Point, StatementRef } from "@core/bodies/structure";
import type { TypeId } from "@types/rows/type-rows";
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
