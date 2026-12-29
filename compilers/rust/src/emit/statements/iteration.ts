import { written, handled, testEdges } from "../frame/events.js";
import {
    nativeSignal,
    signalLeft,
    signalCompleted,
    signalFailed,
    signalExhausted,
} from "@program/targets/control/bodies";
import { continues, excludesMiss, proceed } from "../statements/exits.js";
import { kindArray, kindUnion } from "@types/domains/domains";
import { NextItem, Branch } from "../../tree/statement.js";
import { Point, samePoint } from "@core/bodies/structure";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { Block } from "../../tree/block.js";
import type { Binding } from "../../tree/binding.js";
import { pointer } from "../../layout/loan.js";
import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { Protocol, Loop } from "@core/bodies/statements";
import type { Outcome, Departure } from "@program/targets/control/events";
import { Error, is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Cursor, Elements, Producer, Scalars } from "@core/bodies/statements";
import { Path, BreakTo, Impossible, MoveValue, CopyValue } from "@program/targets/control/events";
import { Evaluate, Request, RequestExits, Traversal as NativeLoop, Hold, exitLoop } from "../../tree/statement.js";
import { ArmSource } from "../values/arm.js";
import { convertUnion } from "../values/union.js";
import { Load, Method, Negated } from "../../tree/expression.js";
import { operand, writeUse } from "../expressions/expression.js";
import { contextIndex, eventAt, outcomesAt } from "../frame/events.js";
import { suspend } from "../suspension/resume.js";
import { depart, unchanged, splitSignal } from "./exits.js";

import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { Traversal } from "@core/bodies/statements";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";

export class TraversalInput implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly source: ExpressionId;
    readonly cursor: Id<Binding> | null;
    constructor(label: uint32, source: ExpressionId, cursor: Id<Binding> | null) {
        this.label = label;
        this.source = source;
        this.cursor = cursor;
    }
}

export function request(
    frame: mut<Frame>,
    page: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    iteration: TraversalInput,
): NativeLoop | null {
    const source = iteration.source;
    const kind: borrow<Protocol<Use>> = loop.protocol;
    const target = frame.name(loop.item);
    const request = eventAt(page.body, loop.request);
    const waiting: borrow<Suspension | null> = loop.waiting;
    if (waiting === null || !samePoint(waiting.point, request.point)) {
        proceed(frame, page, request.point);
    }

    if (is<Cursor<Use>>(kind)) {
        const next = operand(frame, page, kind.advance);
        const at = kind.advance.decision;
        testEdges(frame, page, at);
        frame.begin();
        exhaust(frame, page, loop, iteration.label);
        const empty = frame.end();
        frame.statement(new NextItem(target, next, empty));
        if (at !== null) {
            proceed(frame, page, at);
        }
        return null;
    }
    if (is<Producer>(kind)) {
        frame.begin();
        exhaust(frame, page, loop, iteration.label);
        const exhausted = frame.end();
        const home = iteration.cursor;
        if (home === null) {
            throw new Error("Missing Rust producer");
        }
        let closing: Block | null = null;
        if (waiting !== null) {
            for (let i: uint32 = 0; i < rowCount(waiting.cases); i += 1) {
                const active = rowAt(waiting.cases, i);
                if (active.context === contextIndex(page.body, eventAt(page.body, waiting.point), frame.context)) {
                    closing = suspend(frame, page, waiting, active);
                }
            }
        }
        const answers = outcomesAt(page.body, request, frame.context);
        const failure: borrow<Outcome | null> = answers.failed;
        frame.begin();
        if (!is<Path>(failure) || !splitSignal(frame, page, request, signalFailed, null)) {
            written(frame, page, request, signalFailed, failure);
            if (is<Path>(failure)) {
                depart(frame, page, failure.transfer, null, null);
            }
        }
        const failed = frame.end();
        const exits = new RequestExits(exhausted, is<Path>(failure) ? failed : null, closing);
        frame.statement(new Request(home, target, waiting !== null, exits));
        return null;
    }
    const exhausted: borrow<Outcome | null> = outcomesAt(page.body, request, frame.context).exhausted;
    if (is<Path>(exhausted)) {
        const exit: borrow<Departure> = exhausted.transfer;
        if (is<Point>(exit.arrival) && rowCount(exit.continuation) === 0 && unchanged(page, exit)) {
            handled(frame, page, request, signalExhausted, nativeSignal);
        }
    } else {
        written(frame, page, request, signalExhausted, exhausted);
    }
    const access = loop.deliver.access;
    const index = is<Elements>(kind) ? kind.index : is<Scalars>(kind) ? kind.index : null;
    const scalar = is<Scalars>(kind);
    const changing = !scalar && !loop.deliver.sourceUnchanged;
    const binding = page.body.binding(loop.item);
    const view =
        !scalar &&
        !is<MoveValue>(access) &&
        binding.mode.read() &&
        page.program.types.kind(binding.type).same(kindUnion);
    const copy =
        !scalar &&
        !view &&
        !is<MoveValue>(access) &&
        (is<CopyValue>(access) || !pointer(page.program, binding.type, binding.mode, page.layout));
    let iter = source;
    const collectionType = page.body.expression(loop.source.expression).type;
    if (scalar) {
        const chars = frame.expression(new Method(source, "chars"));
        iter = index === null ? chars : frame.expression(new Method(chars, "enumerate"));
    } else if (!changing && index !== null) {
        const method = is<MoveValue>(access)
            ? "into_iter"
            : page.body.binding(loop.item).mode.mutable()
              ? "iter_mut"
              : "iter";
        const collection = frame.expression(new Method(source, method));
        iter = frame.expression(new Method(collection, "enumerate"));
    } else if (!changing && !is<MoveValue>(access) && page.program.types.kind(collectionType).same(kindArray)) {
        const size = page.program.types.size(page.program.types.extent(collectionType));
        if (size !== null && size === 0) {
            iter = frame.expression(new Method(source, binding.mode.mutable() ? "as_mut_array" : "as_array"));
        }
    }
    let item = target;
    if (view) {
        item = frame.fresh();
        const reference = frame.tree.read(item);
        const place = frame.expression(new Load(reference, true));
        const stored = new ArmSource(binding.type, place, false, false);
        const delivered = convertUnion(frame, page, stored, binding.type, true);
        let handoff = new Hold(target, delivered);
        handoff.authored = true;
        frame.statement(handoff);
    }
    return new NativeLoop(iter, item, index === null ? null : frame.name(index), copy, changing);
}

export function deliver(frame: mut<Frame>, page: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const event = eventAt(page.body, loop.deliver.point);
    const outcome: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).completed;
    written(frame, page, event, signalCompleted, outcome);
    if (is<Path>(outcome)) {
        depart(frame, page, outcome.transfer, null, null);
    }
}

export function exhaust(
    frame: mut<Frame>,
    page: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    label: uint32,
): void {
    const result: borrow<Outcome | null> = outcomesAt(
        page.body,
        eventAt(page.body, loop.request),
        frame.context,
    ).exhausted;
    written(frame, page, eventAt(page.body, loop.request), signalExhausted, result);
    if (is<Path>(result)) {
        depart(frame, page, result.transfer, null, null);
        if (!is<Point>(result.transfer.arrival)) {
            return;
        }
    }
    frame.statement(exitLoop(label));
}

export function close(frame: mut<Frame>, page: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const close: borrow<Use | null> = loop.close;
    if (close !== null) {
        const action = writeUse(frame, page, close, null);
        if (action !== null) {
            frame.statement(new Evaluate(action));
        }
    }
}

export function loopTest(frame: mut<Frame>, page: Source, loop: Loop<Use>, label: uint32): ExpressionId | null {
    const use: borrow<Use | null> = loop.test;
    if (use === null || !page.body.expression(use.expression).reachable) {
        return null;
    }
    const value = operand(frame, page, use);
    const decision = use.decision;
    testEdges(frame, page, decision);
    const at = loop.exhausted;
    if (at === null) {
        throw new Error("Missing selected loop departure");
    }
    const event = eventAt(page.body, at);
    if (!event.reachable || excludesMiss(frame, page, use.decision)) {
        frame.statement(new Evaluate(value));
        if (decision !== null) {
            proceed(frame, page, decision);
        }
        return null;
    }
    const exit: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).left;
    if (is<Impossible>(exit)) {
        written(frame, page, event, signalLeft, exit);
        frame.statement(new Evaluate(value));
        if (decision !== null) {
            proceed(frame, page, decision);
        }
        return null;
    }
    if (!is<Path>(exit)) {
        throw new Error("Missing selected false-test outcome");
    }
    const reason = exit.transfer.pending.reason;
    if (
        !loop.testAfterBody &&
        (decision === null || continues(frame, page, eventAt(page.body, decision))) &&
        is<BreakTo>(reason) &&
        reason.loop.position === label &&
        rowCount(exit.transfer.continuation) === 0 &&
        unchanged(page, exit.transfer) &&
        (!frame.insideFinalizer || rowCount(page.cleanup.nativeGroups(event)) === 1)
    ) {
        handled(frame, page, event, signalLeft, nativeSignal);
        if (decision !== null) {
            proceed(frame, page, decision);
        }
        return value;
    }
    const inverted = frame.expression(new Negated(value));
    frame.begin();
    if (!splitSignal(frame, page, event, signalLeft, null)) {
        written(frame, page, event, signalLeft, exit);
        depart(frame, page, exit.transfer, null, null);
    }
    const leave = frame.end();
    frame.begin();
    const repeat = frame.end();
    frame.statement(new Branch(inverted, leave, repeat));
    if (decision !== null) {
        proceed(frame, page, decision);
    }
    return null;
}
