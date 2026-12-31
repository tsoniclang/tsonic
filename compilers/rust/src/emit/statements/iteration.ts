import { Temporary } from "../../tree/binding.js";
import { primaryWord } from "../frame/bindings.js";
import { indexRole } from "@program/targets/selection/suggestions";
import { contextIndex, eventAt, handled, outcomesAt, written } from "../frame/events.js";
import { tested } from "../expressions/separate.js";
import { nativeSignal, signalExhausted, signalFailed, signalLeft } from "@program/targets/control/bodies";
import { splitSignal } from "../cleanup/entries.js";
import { continues, excludesMiss, unchanged } from "../cleanup/route.js";
import { depart, proceed } from "../cleanup/entries.js";
import { kindArray, kindUnion } from "@types/domains/domains";
import {
    Branch,
    Declare,
    Group,
    Store,
    Assign,
    Evaluate,
    Repeat,
    Jump,
    Return,
    Hold,
    Traversal as NativeLoop,
    NextItem,
    Request,
    RequestExits,
    exitLoop,
} from "../../tree/statement.js";
import { BindingRef, Point, samePoint } from "@core/bodies/structure";
import { Error, type ImplicitlyCopyable, type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { Block } from "../../tree/block.js";
import { Binding } from "../../tree/binding.js";
import type { Source } from "../frame/source.js";
import { Cursor, Elements, type Loop, Producer, type Protocol, Scalars, type Traversal } from "@core/bodies/statements";
import {
    BreakTo,
    CopyValue,
    type Departure,
    Impossible,
    type ItemDelivery,
    MoveValue,
    type Outcome,
    Path,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import { rowAt, rowCount } from "@platform/list";
import { ArmSource } from "../values/arm.js";
import { convertUnion } from "../values/union.js";
import { Address, Load, Method, Negated, Optional, Variable } from "../../tree/expression.js";
import { discard } from "../expressions/places.js";
import { operand, writeUse } from "../expressions/expression.js";
import { suspend } from "../suspension/resume.js";
import type { ExpressionId, Frame } from "../frame/frame.js";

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

export function producerCursor(
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): Id<Binding> | null {
    if (!is<Producer>(loop.protocol)) {
        return null;
    }
    const saved = loop.source.save;
    const value = frame.tree.expressionAt(source);
    if (
        saved !== null &&
        is<Variable>(value) &&
        value.name.same(frame.name(saved)) &&
        !frame.tree.bindings.at(value.name).manual
    ) {
        const first = frame.unhold(value.name, false);
        if (first !== null) {
            const initial = frame.expression(new Optional(first));
            frame.statement(new Hold(value.name, initial));
            return value.name;
        }
    }
    const cursor = frame.fresh();
    const wrapped = frame.expression(new Optional(source));
    frame.statement(new Hold(cursor, wrapped));
    if (saved !== null) {
        const owner = frame.name(saved);
        const rest = frame.tree.read(cursor);
        frame.tree.redirect(owner, rest);
    }
    return cursor;
}

export function request(
    frame: mut<Frame>,
    page: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    iteration: TraversalInput,
): NativeLoop | null {
    const kind: borrow<Protocol<Use>> = loop.protocol;
    const target = frame.name(loop.item);
    const request = eventAt(page.body, loop.request);
    const waiting: borrow<Suspension | null> = loop.waiting;
    if (waiting === null || !samePoint(waiting.point, request.point)) {
        proceed(frame, page, request.point);
    }

    if (is<Cursor<Use>>(kind)) {
        const at = kind.advance.decision;
        const formed = operand(frame, page, kind.advance);
        const next = tested(frame, page, at, formed);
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
    return collectionLoop(frame, page, loop, iteration.source);
}

function collectionLoop(
    frame: mut<Frame>,
    page: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): NativeLoop {
    const kind: borrow<Protocol<Use>> = loop.protocol;
    const target = frame.name(loop.item);
    const access = loop.deliver.access;
    const index = is<Elements>(kind) ? kind.index : is<Scalars>(kind) ? kind.index : null;
    const scalar = is<Scalars>(kind);
    const changing = !scalar && !loop.deliver.sourceUnchanged;
    const binding = page.body.binding(loop.item);
    const borrowedUnion =
        !scalar &&
        !is<MoveValue>(access) &&
        binding.mode.read() &&
        page.program.types.kind(binding.type).same(kindUnion);
    const copy =
        !scalar &&
        !borrowedUnion &&
        !is<MoveValue>(access) &&
        (is<CopyValue>(access) || !page.layout.pointer(binding.type, binding.mode));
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
    if (borrowedUnion && !page.wholeBinding(loop.item)) {
        item = frame.fresh();
        const reference = frame.tree.read(item);
        const place = frame.expression(new Load(reference, true));
        const stored = new ArmSource(binding.type, place, false, false);
        const delivered = convertUnion(frame, page, stored, binding.type, true);
        let handoff = new Hold(target, delivered);
        handoff.authored = true;
        frame.statement(handoff);
    }
    const cursor = changing
        ? frame.tree.bindings.add(
              new Binding(null, new Temporary("index", primaryWord(indexRole.names(null))), false, null),
          )
        : null;
    if (changing) {
        const collection = frame.tree.expressionAt(iter);
        if (is<Address>(collection) && !collection.mutable && is<Variable>(frame.tree.expressionAt(collection.place))) {
            iter = collection.place;
        }
    }
    return new NativeLoop(iter, item, index === null ? null : frame.name(index), copy, cursor);
}

export function deliver(frame: mut<Frame>, page: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    proceed(frame, page, loop.deliver.point);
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
    const split = is<Path>(result) && splitSignal(frame, page, eventAt(page.body, loop.request), signalExhausted, null);
    if (!split) {
        written(frame, page, eventAt(page.body, loop.request), signalExhausted, result);
    }
    if (is<Path>(result)) {
        if (!split) {
            depart(frame, page, result.transfer, null, null);
        }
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
            discard(frame, action);
        }
    }
}

// An initial statement that never ends leaves no loop.
export function starts(page: Source, loop: Loop<Use>): boolean {
    if (page.body.statement(loop.body).reachable) {
        return true;
    }
    const test: borrow<Use | null> = loop.test;
    return !loop.testAfterBody && test !== null && page.body.expression(test.expression).reachable;
}

export function loopTest(frame: mut<Frame>, page: Source, loop: Loop<Use>, label: uint32): ExpressionId | null {
    const use: borrow<Use | null> = loop.test;
    if (use === null || !page.body.expression(use.expression).reachable) {
        return null;
    }
    const decision = use.decision;
    const formed = operand(frame, page, use);
    const value = tested(frame, page, decision, formed);
    const at = loop.exhausted;
    if (at === null) {
        throw new Error("Missing selected loop departure");
    }
    const event = eventAt(page.body, at);
    if (!event.reachable || excludesMiss(frame, page, use.decision)) {
        discard(frame, value);
        if (decision !== null) {
            proceed(frame, page, decision);
        }
        return null;
    }
    const exit: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).left;
    if (is<Impossible>(exit)) {
        written(frame, page, event, signalLeft, exit);
        discard(frame, value);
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

// Only declarations in this scope can lengthen the life of a value across the step.
export function scopeBeforeStep(frame: Frame, page: Source, body: Block): boolean {
    for (let i: uint32 = 0; i < body.count; i += 1) {
        const row = frame.tree.statement(body, i);
        if (is<Store | Assign | Evaluate | Repeat | Jump | Return>(row)) {
            continue;
        }
        if (is<Branch>(row) && !row.guard) {
            continue;
        }
        if (is<Group>(row)) {
            if ((!row.scoped || body.count === 1) && scopeBeforeStep(frame, page, row.body)) {
                return true;
            }
            continue;
        }
        if (!is<Hold | Declare>(row)) {
            return true;
        }
        const name = is<Hold>(row) ? row.target : row.variable.name;
        if (name.position < frame.first || name.position - frame.first >= rowCount(frame.storage)) {
            return true;
        }
        const id = new BindingRef(page.body.owner, name.position - frame.first);
        const local = page.body.binding(id);
        if (
            !local.mode.owned() ||
            local.storage.requiresBacking ||
            local.storage.captured ||
            local.storage.suspended ||
            !page.layout.bitwise(local.type)
        ) {
            return true;
        }
    }
    return false;
}
