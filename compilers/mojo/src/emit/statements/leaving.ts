import { resultSource, returned, returnedArm } from "../frame/returning.js";
import { leaving, Leave } from "./exits.js";
import { follow, complete } from "../cleanup/entries.js";
import { loopJump } from "../cleanup/route.js";
import { type Point, type StatementRef } from "@core/bodies/structure";
import { decide, handled, disposition } from "../frame/signals.js";
import { signalLeft, Ordinary } from "@program/targets/control/bodies";
import { kindNever, kindVoid } from "@types/domains/domains";
import { reference, type ExpressionId, negated } from "../frame/expression.js";
import {
    type StatementKind,
    Sequence,
    ReturnValue,
    ThrowValue,
    BreakLoop,
    ContinueLoop,
    CloseBody,
} from "@core/bodies/statements";
import { type Outcome, Path, type ItemDelivery, type Suspension, type Use } from "@program/targets/control/events";
import { readInput, deliveredType } from "../expressions/places.js";
import type { Block } from "../../tree/block.js";
import { Evaluate as Discard, If, Jump, Raise, Return, Variable, jumpBreak } from "../../tree/statement.js";
import { ReturnSlot, type Frame } from "../frame/frame.js";
import { heldOf, resultHeld } from "../frame/held.js";
import { finishStep } from "../cleanup/route.js";
import { InputType, typedInput } from "../values/union.js";
import { temporary } from "../../tree/binding.js";
import { valueType, wholeResult } from "../types/typing.js";
import { required, writeUse } from "../expressions/expression.js";
import { Error, type borrow, is, type mut } from "@platform/core";
import { outcomesAt, eventAt } from "../frame/events.js";
import { rowAt, rowCount } from "@platform/list";
import type { Reading } from "../frame/source.js";
import { needsFrame } from "../../selection/frames.js";
import { Literal } from "@core/bodies/expressions";

// The test of a loop with its exit. With `condition` a test that needs no statement is given back for `while test:`.
export function testLoop(
    reading: Reading,
    frame: mut<Frame>,
    test: Use,
    exhausted: Point | null,
    condition: boolean,
): ExpressionId | null {
    if (!reading.body.expression(test.expression).reachable) {
        return null;
    }
    const start = frame.written();
    const value = required(reading, frame, test);
    if (exhausted === null) {
        throw new Error("Missing exit for a tested loop");
    }
    decide(reading, frame, test.decision);
    const event = eventAt(reading.body, exhausted);
    frame.begin();
    if (event.reachable) {
        const exit: borrow<Outcome | null> = outcomesAt(event, frame.contextAt(event)).left;
        if (exit !== null) {
            handled(reading, frame, event, signalLeft, disposition(exit));
            follow(reading, frame, exit);
        }
        if (exit === null || !is<Path>(exit)) {
            frame.statement(jumpBreak);
        }
    } else {
        frame.statement(jumpBreak);
    }
    const leave = frame.end();
    const native = condition && frame.written() === start && onlyBreaks(frame, leave);
    if (!native) {
        const stop = negated(frame.link.tree, value);
        frame.statement(new If(stop, leave, null));
    }
    if (test.decision !== null) {
        complete(reading, frame, test.decision);
    }
    return native ? value : null;
}

function onlyBreaks(frame: Frame, block: Block): boolean {
    if (block.count !== 1) {
        return false;
    }
    const row = frame.link.tree.statement(block, 0);
    return is<Jump>(row) && row.same(jumpBreak);
}

// Mojo 1.3 can crash lowering a return through a throwing finally, and it refuses the use of
// a loan without a tracked origin after a consuming call there. End a terminal suite locally
// and deliver its result beyond finally.
export function returnSlot(
    reading: Reading,
    frame: mut<Frame>,
    id: StatementRef,
    body: StatementRef,
): ReturnSlot | null {
    const result = reading.body.signature.result;
    const kind = reading.program.types.kind(result.type);
    if (!is<Ordinary>(reading.body.form) || !result.mode.owned() || kind.same(kindVoid) || kind.same(kindNever)) {
        return null;
    }
    const suite: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(body).kind;
    if (!is<Sequence>(suite) || rowCount(suite.children) === 0) {
        return null;
    }
    const count = rowCount(suite.children);
    const statement = reading.body.statement(rowAt(suite.children, count - 1));
    const last: borrow<StatementKind<Use, Suspension, ItemDelivery>> = statement.kind;
    if (!statement.reachable || !is<ReturnValue<Use>>(last)) {
        return null;
    }
    const operand: borrow<Use | null> = last.value;
    if (
        operand === null ||
        reading.program.types.kind(reading.body.expression(operand.expression).type).same(kindNever)
    ) {
        return null;
    }
    const name = frame.link.tree.bindings.add(temporary("result", 1));
    const type = valueType(frame.link, result.type);
    frame.statement(new Variable(name, type, null));
    return new ReturnSlot(reference(frame.link.tree, name), count === 1 ? null : id);
}

export function writeReturnValue(reading: Reading, frame: mut<Frame>, id: StatementRef, node: ReturnValue<Use>): void {
    const result: borrow<Use | null> = node.value;
    let value: ExpressionId | null = null;
    let constant = false;
    if (result !== null) {
        constant = is<Literal>(reading.body.expression(result.expression).kind);
        const kind = reading.program.types.kind(reading.body.expression(result.expression).type);
        if (kind.same(kindNever) || kind.same(kindVoid)) {
            const returned = writeUse(reading, frame, result);
            if (returned !== null) {
                frame.statement(new Discard(returned, true));
            }
            if (kind.same(kindNever)) {
                return;
            }
        } else {
            frame.returning = result.expression;
            const observed = writeUse(reading, frame, result);
            frame.returning = null;
            if (observed === null) {
                return;
            }
            const output = reading.body.signature.result;
            const source = deliveredType(reading, result);
            const whole = wholeResult(frame.link, reading.body.number, output.type, output.mode);
            const loan = output.mode.read() && !whole;
            const operand = loan ? readInput(reading, frame, result, observed) : observed;
            value = returnedArm(reading, frame, result, source, operand);
            if (value === null) {
                // A task gives the value that its type names, and that value is always owned.
                const declared = resultSource(frame);
                const given = is<Ordinary>(reading.body.form)
                    ? typedInput(
                          frame,
                          source,
                          new InputType(output.type, declared),
                          whole || output.mode.owned(),
                          operand,
                      )
                    : typedInput(
                          frame,
                          source,
                          new InputType(reading.program.types.argument(output.type, 0), null),
                          true,
                          observed,
                      );
                const held = resultHeld(heldOf(frame.link, declared, output.type, output.mode), whole);
                value = returned(reading, frame, result, given, held);
            }
        }
    }
    if (!leaving(reading, frame, new Leave(node.leave, node.install, value, constant))) {
        if (needsFrame(reading.body)) {
            finishStep(frame, value, false);
        } else {
            frame.statement(new Return(value));
        }
    }
}

export function writeThrowValue(reading: Reading, frame: mut<Frame>, id: StatementRef, node: ThrowValue<Use>): void {
    const failure = required(reading, frame, node.error);
    if (!leaving(reading, frame, new Leave(node.leave, null, failure, false))) {
        frame.loud += 1;
        frame.statement(new Raise(failure));
    }
}

export function writeBreakLoop(reading: Reading, frame: mut<Frame>, id: StatementRef, node: BreakLoop): void {
    if (!leaving(reading, frame, new Leave(node.leave, null, null, false))) {
        loopJump(frame, node.loop, false);
    }
}

export function writeContinueLoop(reading: Reading, frame: mut<Frame>, id: StatementRef, node: ContinueLoop): void {
    if (!leaving(reading, frame, new Leave(node.leave, null, null, false))) {
        loopJump(frame, node.loop, true);
    }
}

export function writeCloseBody(reading: Reading, frame: mut<Frame>, id: StatementRef, node: CloseBody): void {
    if (!leaving(reading, frame, new Leave(node.leave, null, null, false))) {
        if (needsFrame(reading.body)) {
            finishStep(frame, null, true);
        } else {
            frame.statement(new Return(null));
        }
    }
}
