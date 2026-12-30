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
import { Fallible, Instruction } from "../../tree/expression.js";
import { Growth } from "../../tree/instruction.js";
import { Hold } from "../../tree/statement.js";
import type { Point } from "@core/bodies/structure";
import { RangeCall, entryBlock } from "../cleanup/entries.js";
import type { Source } from "../frame/source.js";
import { continues, depart, directFinish, proceed, splitSignal } from "../statements/exits.js";
import { eventAt, handled, nativeReplacement, outcomesAt, written } from "../frame/events.js";

// The value of an expression and the exits that its last operation takes.
export function afterValue(frame: mut<Frame>, page: Source, value: ExpressionId, at: Point | null): ExpressionId {
    if (at === null) {
        return value;
    }
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        return value;
    }
    const answers = outcomesAt(page.body, event, frame.context);
    if (!answers.completesReceiver && continues(frame, page, event)) {
        proceed(frame, page, at);
        return value;
    }
    const name = frame.fresh();
    frame.statement(new Hold(name, value));
    proceed(frame, page, at);
    return frame.tree.read(name);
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
            const op = frame.tree.expressions.at(delivered);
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
            delivered = frame.expression(new Instruction(op.operation, op.inputs, op.element, op.place, growth));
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
    frame.begin();
    if (!splitSignal(frame, page, event, signalFailed, null)) {
        depart(frame, page, exit, null, null);
        handled(frame, page, event, signalFailed, writtenSignal);
    }
    const failed = frame.end();
    return frame.expression(new Fallible(delivered, failed, unit));
}
