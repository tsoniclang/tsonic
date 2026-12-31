import { Wait, type ExpressionKind } from "@core/bodies/expressions";
import { ExpressionRef, samePoint, type Point } from "@core/bodies/structure";
import { checkBound } from "./bounds.js";
import type { Fault } from "@types/domains/operators";
import { BoundCheck, Use, Impossible, type Event, type Suspension } from "@program/targets/control/events";
import {
    type Invocation,
    signalYes as onYes,
    signalNo as onNo,
    signalCompleted as completed,
    signalReplacement as replacement,
    signalFailed as failed,
} from "@program/targets/control/bodies";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import { contexts, eventAt } from "../frame/events.js";
import { quiet, complete, writeSignal, protectedWork } from "../cleanup/entries.js";
import { present } from "../values/union.js";
import { content, held } from "../values/place.js";
import { Address, Stored } from "../frame/address.js";
import { Closed } from "../frame/closed.js";
import { environmentEnd } from "../cleanup/release.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Types } from "@types/formation/formation";
import { kindVoid } from "@types/domains/domains";
import { If, Evaluate, type Statement, Variable } from "../../tree/statement.js";
import { nativeStep, checkResults, explicitWork } from "../cleanup/groups.js";
import { keywordEmpty } from "../../tree/literal.js";
import { receipt, type Frame } from "../frame/frame.js";
import { type Source } from "../frame/source.js";
import { IdList } from "@base/identity/list";
import { Binding } from "../../tree/binding.js";
import { Assign } from "../../tree/expression.js";
import { type ExpressionId, reference } from "../frame/expression.js";

function variable(frame: mut<Frame>, name: Binding): ExpressionId {
    const id = frame.link.tree.bindings.add(name);
    frame.statement(new Variable(id, null));
    return reference(frame.link.tree, id);
}

export function temporary(frame: mut<Frame>, keyed: boolean, name: Binding): Stored {
    const base = variable(frame, name);
    return new Stored(base, keyed ? variable(frame, new Binding("key", 1)) : null);
}

export function assign(frame: mut<Frame>, items: mut<IdList<Statement>>, result: Stored, value: Stored): void {
    const write = frame.link.tree.addExpression(new Assign(result.value, value.value));
    items.append(frame.link.tree.addStatement(new Evaluate(write)));
    const key = result.key;
    const other = value.key;
    if (key !== null && other !== null) {
        const store = frame.link.tree.addExpression(new Assign(key, other));
        items.append(frame.link.tree.addStatement(new Evaluate(store)));
    }
}

function receives(source: Source, event: Event): boolean {
    const id = event.point.node;
    if (!is<ExpressionRef>(id)) {
        return false;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(id).kind;
    return (
        is<Wait<Use, Suspension>>(kind) &&
        samePoint(event.point, kind.waiting.point) &&
        source.layout.outside.gives(source.body.expression(kind.task.expression).type)
    );
}

export function enclosed(frame: Frame, source: Source, event: Event): boolean {
    return (
        event.reachable &&
        (explicitWork(frame, source, event, replacement) ||
            explicitWork(frame, source, event, failed) ||
            receives(source, event))
    );
}

// try { action(); } finally { action.release?.(); }
export function consumed(frame: mut<Frame>, source: Source, type: TypeId, callee: ExpressionId, value: Stored): Stored {
    const types: borrow<Types> = source.program.types;
    let result = value;
    let items = new IdList<Statement>();
    if (types.kind(types.resultType(type)).same(kindVoid)) {
        items.append(frame.link.tree.addStatement(new Evaluate(value.value)));
        result = new Stored(frame.link.tree.addExpression(keywordEmpty), null);
    } else {
        result = temporary(frame, value.key !== null, new Binding("result", 1));
        assign(frame, items, result, value);
    }
    const body = frame.link.tree.block(items);
    const context = new Closed(source.program, source.layout, frame.executor);
    const end = environmentEnd(frame.link, context, type, callee);
    let ends = new IdList<Statement>();
    ends.append(frame.link.tree.addStatement(new Evaluate(end)));
    const finalizer = frame.link.tree.block(ends);
    frame.finalize(body, finalizer);
    return result;
}

export function protectedOperation(
    frame: mut<Frame>,
    source: Source,
    event: Event,
    value: Stored,
    effect: boolean,
): Stored {
    let items = frame.leave();
    if (!event.reachable) {
        for (let i: uint32 = 0; i < items.count(); i += 1) {
            frame.include(items.at(i));
        }
        return value;
    }
    let result = value;
    const replacing = explicitWork(frame, source, event, replacement);
    if (!replacing) {
        nativeStep(frame, source, event, replacement);
    }
    const protects = explicitWork(frame, source, event, failed);
    const capture = receives(source, event);
    if (replacing || protects || capture) {
        if (effect) {
            items.append(frame.link.tree.addStatement(new Evaluate(value.value)));
            result = new Stored(frame.link.tree.addExpression(keywordEmpty), null);
        } else {
            result = temporary(frame, value.key !== null, new Binding("result", 1));
            assign(frame, items, result, value);
        }
        let block = frame.link.tree.block(items);
        if (capture) {
            let guarded = new IdList<Statement>();
            const caught = receipt(frame.link, block);
            guarded.append(frame.link.tree.addStatement(caught));
            block = frame.link.tree.block(guarded);
        }
        if (replacing) {
            if (!protects) {
                nativeStep(frame, source, event, failed);
            }
            writeSignal(frame, source, event, replacement, block);
        } else {
            protectedWork(frame, source, block, event, null);
        }
    } else {
        nativeStep(frame, source, event, failed);
        for (let i: uint32 = 0; i < items.count(); i += 1) {
            frame.include(items.at(i));
        }
    }
    return result;
}

export function delivery(frame: mut<Frame>, source: Source, event: Event, value: Stored): Stored {
    let result = value;
    if (!event.reachable) {
        return result;
    }
    checkResults(frame, source, event);
    if (explicitWork(frame, source, event, completed)) {
        result = held(frame, result);
        writeSignal(frame, source, event, completed, null);
    } else {
        nativeStep(frame, source, event, completed);
    }
    return result;
}

export function load(frame: mut<Frame>, value: Stored): ExpressionId {
    const field = value.field;
    if (field !== null && field.companion !== null) {
        return content(frame.link.tree, new Address(value.value, field.companion, null, null));
    }
    return value.key === null ? value.value : content(frame.link.tree, new Address(value.value, value.key, null, null));
}

export function completedValue(frame: mut<Frame>, source: Source, point: Point | null, value: Stored): Stored {
    if (point === null) {
        return value;
    }
    if (quiet(frame, source, point)) {
        nativeStep(frame, source, eventAt(source.body, point), completed);
        return value;
    }
    const saved = held(frame, value);
    complete(frame, source, point);
    return saved;
}

export function testInput(frame: mut<Frame>, source: Source, use: Use, value: Stored): Stored {
    const point = use.handoff;
    const branch = use.decision;
    if (samePoint(point, use.observe) || (branch !== null && samePoint(point, branch))) {
        return value;
    }
    return completedValue(frame, source, point, value);
}

export function knownDecision(frame: Frame, source: Source, point: Point | null): boolean | null {
    if (point === null) {
        return null;
    }
    const event = eventAt(source.body, point);
    if (!event.reachable) {
        return null;
    }
    let answer: boolean | null = null;
    for (let i: uint32 = 0; i < contexts(event); i += 1) {
        const exits = event.at(i);
        if (exits.yes === null || exits.no === null || is<Impossible>(exits.yes) === is<Impossible>(exits.no)) {
            return null;
        }
        const possible = is<Impossible>(exits.no);
        if (answer !== null && possible !== answer) {
            return null;
        }
        answer = possible;
    }
    return answer;
}

export function decision(
    frame: mut<Frame>,
    source: Source,
    test: Use | Point,
    result: Stored,
    presence: boolean,
): Stored {
    const point = is<Use>(test) ? test.decision : test;
    if (point === null) {
        return result;
    }
    const input = is<Use>(test) ? testInput(frame, source, test, result) : result;
    const event = eventAt(source.body, point);
    if (!event.reachable) {
        return input;
    }
    const yes = explicitWork(frame, source, event, onYes);
    const no = explicitWork(frame, source, event, onNo);
    if (!yes && !no) {
        nativeStep(frame, source, event, onYes);
        nativeStep(frame, source, event, onNo);
        return input;
    }
    const saved = held(frame, input);
    const current = load(frame, saved);
    const branch = presence ? present(frame.link.tree, current) : current;
    frame.enter();
    writeSignal(frame, source, event, onYes, null);
    const first = frame.leave();
    frame.enter();
    writeSignal(frame, source, event, onNo, null);
    const second = frame.leave();
    const take = frame.link.tree.block(first);
    const skip = no ? frame.link.tree.block(second) : null;
    frame.statement(new If(branch, take, skip));
    return saved;
}

export function bounds(frame: mut<Frame>, source: Source, point: Point, base: ExpressionId | null): void {
    const event = eventAt(source.body, point);
    const check: borrow<Fault | BoundCheck | null> = event.check;
    if (event.reachable && is<BoundCheck>(check)) {
        checkBound(frame, source, check, event, base);
    }
}
