import type { Id } from "@base/identity/id";
import { Binding } from "../../tree/binding.js";
import { countOf } from "../values/slice.js";
import { ArrayShape, ListShape, type Shape, SliceShape } from "../../layout/model/shape.js";
import { cell } from "../../layout/loans/forms.js";
import { explicitWork, nativeStep } from "../cleanup/groups.js";
import { closedByLoop } from "../cleanup/ordered.js";
import {
    signalClosed as closed,
    signalExhausted as exhausted,
    signalCompleted,
    signalFailed,
    signalLeft,
    signalNo,
    signalYes,
} from "@program/targets/control/bodies";
import { complete, quiet, writeSignal } from "../cleanup/entries.js";
import { IdList } from "@base/identity/list";
import {
    Cursor,
    Elements,
    type Loop,
    Producer,
    type Protocol,
    Scalars,
    type Sequence,
    type StatementKind,
    Traversal,
} from "@core/bodies/statements";
import { rowAt, rowCount } from "@platform/list";
import { Error, type ImplicitlyCopyable, type borrow, is, type mut, type uint32 } from "@platform/core";
import { CopyValue, Lend, type ItemDelivery, type Suspension, type Use } from "@program/targets/control/events";
import { Assign, Element, type Expression } from "../../tree/expression.js";
import { runtimeOpen, runtimeOpenAsync } from "../../runtime/catalog.js";
import { operatorAdd, operatorAwait, operatorEqual, operatorLess, operatorNot } from "../../tree/operator.js";
import { Break, If, Variable } from "../../tree/statement.js";
import { copied, same } from "../values/copy.js";
import { resume, suspend } from "../suspension/resume.js";
import { decision, protectedOperation } from "../expressions/result.js";
import { wholeBinding } from "../expressions/places.js";
import { writeUse, writeWhole } from "../expressions/expression.js";
import { eventAt, loopLimit } from "../frame/events.js";
import {
    type ExpressionId,
    binary,
    integer,
    invokeMember,
    member,
    nothing,
    reference,
    unary,
} from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Stored } from "../frame/address.js";
import { declare } from "../frame/declarations.js";
import type { Tree } from "../../tree/tree.js";

export type Walk = Traversal<Use, Suspension, ItemDelivery>;

export function deliver(frame: mut<Frame>, source: Source, loop: Walk, value: Stored): void {
    const type = source.body.binding(loop.item).type;
    const item = is<CopyValue>(loop.deliver.access)
        ? new Stored(copied(frame.link, source.layout, type, value.value), null)
        : value;
    const tree: borrow<Tree> = frame.link.tree;
    if (
        item.key === null &&
        frame.homes.unnamed(loop.item) &&
        frame.homes.key(loop.item) === null &&
        tree.repeatable(item.value)
    ) {
        frame.homes.alias(loop.item, item.value, null, item.value);
    } else {
        declare(frame, source, loop.item, item);
    }
    complete(frame, source, loop.deliver.point);
}

export function nativeElements(frame: Frame, source: Source, loop: Walk, shape: Shape): boolean {
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    const dense = is<ArrayShape>(shape) ? !shape.packed : is<ListShape>(shape) && !shape.packed;
    const local = source.body.binding(loop.item);
    return (
        dense &&
        !source.layout.outside.gives(source.body.expression(loop.source.expression).type) &&
        loop.deliver.sourceUnchanged &&
        is<Elements>(protocol) &&
        protocol.index === null &&
        plainItem(frame, source, loop) &&
        (!is<CopyValue>(loop.deliver.access) || same(source.layout, local.type))
    );
}

// The variable of a native loop can be the item itself.
function plainItem(frame: Frame, source: Source, loop: Walk): boolean {
    const local = source.body.binding(loop.item);
    return frame.homes.key(loop.item) === null && !local.mutable && !cell(source.program.types, local);
}

export function controlledRequest(frame: Frame, source: Source, loop: Walk): boolean {
    if (is<Cursor<Use>>(loop.protocol)) {
        return true;
    }
    if (!is<Producer>(loop.protocol)) {
        return false;
    }
    const owner = loop.source.save;
    if (owner !== null && source.ends(owner)) {
        return frame.limits.at(source.body.binding(owner).scope.position) !== loopLimit;
    }
    return requestWork(frame, source, loop);
}

// The native loops of a sequence are chosen before its first event, because the choice drops their flags.
export function chooseLoops(frame: mut<Frame>, source: Source, node: Sequence): void {
    for (let i: uint32 = 0; i < rowCount(node.children); i += 1) {
        const row = source.body.statement(rowAt(node.children, i));
        const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = row.kind;
        if (row.reachable && is<Traversal<Use, Suspension, ItemDelivery>>(kind)) {
            chooseLoop(frame, source, kind);
        }
    }
}

function chooseLoop(frame: mut<Frame>, source: Source, loop: Walk): void {
    const owner = loop.source.save;
    if (!is<Producer>(loop.protocol) || owner === null || !source.ends(owner)) {
        return;
    }
    if (!closedByLoop(frame, source, owner)) {
        return;
    }
    const scope = source.body.binding(owner).scope;
    const explicit = frame.limits.at(scope.position);
    if (
        rowAt(source.cleanup.regions, scope.position) === null &&
        (!quiet(frame, source, loop.source.handoff) || requestWork(frame, source, loop))
    ) {
        return;
    }
    frame.limits.replace(scope.position, loopLimit);
    if (requestWork(frame, source, loop)) {
        frame.limits.replace(scope.position, explicit);
    }
}

function requestWork(frame: Frame, source: Source, loop: Walk): boolean {
    const at = eventAt(source.body, loop.request);
    const wait: borrow<Suspension | null> = loop.waiting;
    return (
        explicitWork(frame, source, at, signalFailed) ||
        explicitWork(frame, source, at, signalCompleted) ||
        (wait !== null && explicitWork(frame, source, eventAt(source.body, wait.point), signalFailed))
    );
}

export function nativeRequest(frame: mut<Frame>, source: Source, loop: Walk): void {
    complete(frame, source, loop.request);
    nativeStep(frame, source, eventAt(source.body, loop.request), signalFailed);
    const wait: borrow<Suspension | null> = loop.waiting;
    if (wait !== null) {
        const waiting = eventAt(source.body, wait.point);
        nativeStep(frame, source, waiting, signalFailed);
        nativeStep(frame, source, waiting, closed);
    }
}

export function exhaustionWork(frame: Frame, source: Source, loop: Walk): boolean {
    const waiting: borrow<Suspension | null> = loop.waiting;
    return (
        explicitWork(frame, source, eventAt(source.body, loop.request), exhausted) ||
        (waiting !== null && explicitWork(frame, source, eventAt(source.body, waiting.point), exhausted)) ||
        explicitWork(frame, source, eventAt(source.body, loop.exhausted), signalLeft)
    );
}

export function exhaust(frame: mut<Frame>, source: Source, loop: Walk): void {
    writeSignal(frame, source, eventAt(source.body, loop.request), exhausted, null);
    const waiting: borrow<Suspension | null> = loop.waiting;
    if (waiting !== null) {
        writeSignal(frame, source, eventAt(source.body, waiting.point), exhausted, null);
    }
    writeSignal(frame, source, eventAt(source.body, loop.exhausted), signalLeft, null);
}

export function close(frame: mut<Frame>, source: Source, loop: Walk): void {
    const release: borrow<Use | null> = loop.close;
    if (release !== null) {
        const result = writeUse(frame, source, release);
        frame.effect(result.value);
    }
}

export function advanceCursor(frame: mut<Frame>, source: Source, loop: Walk, cursor: Cursor<Use>): void {
    const next = writeWhole(frame, source, cursor.advance);
    const item = frame.keep(next.value, "next");
    const key = next.key;
    const saved = new Stored(item, key === null ? null : frame.keep(key, "key"));
    nativeRequest(frame, source, loop);
    const empty = nothing(frame.link.tree);
    const done = binary(frame.link.tree, operatorEqual, item, empty);
    const branch = cursor.advance.decision;
    if (branch === null) {
        throw new Error("Missing cursor exhaustion decision");
    }
    const test = eventAt(source.body, branch);
    frame.enter();
    writeSignal(frame, source, test, signalYes, null);
    exhaust(frame, source, loop);
    frame.statement(new Break(null));
    const items = frame.leave();
    const end = frame.link.tree.block(items);
    frame.statement(new If(done, end, null));
    writeSignal(frame, source, test, signalNo, null);
    complete(frame, source, branch);
    deliver(frame, source, loop, saved);
}

export function advance(frame: mut<Frame>, source: Source, loop: Walk, sequence: ExpressionId): void {
    const request = eventAt(source.body, loop.request);
    const waiting: borrow<Suspension | null> = loop.waiting;
    frame.enter();
    const argumentsList = new IdList<Expression>();
    const call = invokeMember(frame.link.tree, sequence, "next", argumentsList);
    const requested = protectedOperation(frame, source, request, new Stored(call, null), false);
    let result = frame.keep(requested.value, "next");
    if (waiting !== null) {
        const at = eventAt(source.body, waiting.point);
        if (at.reachable) {
            suspend(frame, source, waiting);
        }
        frame.enter();
        const value = unary(frame.link.tree, operatorAwait, result);
        nativeStep(frame, source, at, closed);
        const awaited = protectedOperation(frame, source, at, new Stored(value, null), false);
        result = frame.keep(awaited.value, "item");
        if (at.reachable) {
            resume(frame, source, waiting);
        } else {
            complete(frame, source, waiting.ready);
        }
    }
    const done = member(frame.link.tree, result, "done");
    frame.enter();
    exhaust(frame, source, loop);
    frame.statement(new Break(null));
    const items = frame.leave();
    const end = frame.link.tree.block(items);
    frame.statement(new If(done, end, null));
    complete(frame, source, loop.request);
    const item = member(frame.link.tree, result, "value");
    deliver(frame, source, loop, new Stored(item, null));
}

export function loopTest(frame: mut<Frame>, source: Source, loop: Loop<Use>): ExpressionId | null {
    const test: borrow<Use | null> = loop.test;
    if (test === null) {
        return null;
    }
    frame.enter();
    const raw = writeUse(frame, source, test);
    const value = decision(frame, source, test, raw, false);
    const prefix = frame.leave();
    const exit = loop.exhausted;
    if (exit === null) {
        throw new Error("Missing false exit for a loop test");
    }
    const leave = eventAt(source.body, exit);
    const finish = test.decision;
    const simpleJoin = finish === null || quiet(frame, source, finish);
    if (prefix.count() === 0 && simpleJoin && !explicitWork(frame, source, leave, signalLeft)) {
        nativeStep(frame, source, leave, signalLeft);
        if (finish !== null) {
            nativeStep(frame, source, eventAt(source.body, finish), signalCompleted);
        }
        return value.value;
    }
    for (let i: uint32 = 0; i < prefix.count(); i += 1) {
        frame.include(prefix.at(i));
    }
    const done = unary(frame.link.tree, operatorNot, value.value);
    frame.enter();
    writeSignal(frame, source, leave, signalLeft, null);
    frame.statement(new Break(null));
    const items = frame.leave();
    const body = frame.link.tree.block(items);
    frame.statement(new If(done, body, null));
    if (finish !== null) {
        complete(frame, source, finish);
    }
    return null;
}

export class Header implements ImplicitlyCopyable {
    readonly sequence: ExpressionId;
    readonly iterator: Id<Binding> | null;
    readonly index: Variable | null;
    readonly test: ExpressionId | null;
    readonly controlled: boolean;

    constructor(
        sequence: ExpressionId,
        iterator: Id<Binding> | null,
        index: Variable | null,
        test: ExpressionId | null,
        controlled: boolean,
    ) {
        this.sequence = sequence;
        this.iterator = iterator;
        this.index = index;
        this.test = test;
        this.controlled = controlled;
    }
}

// A library gives an iterable. The loop requests from its iterator, and an
// early exit returns that iterator. So the owner that the loop has to end
// becomes the iterator as soon as it is open.
function opened(frame: mut<Frame>, source: Source, loop: Walk, iterable: ExpressionId): ExpressionId {
    frame.enter();
    let args = new IdList<Expression>();
    args.append(iterable);
    const open = frame.link.invoke(loop.waiting !== null ? runtimeOpenAsync : runtimeOpen, args);
    const at = eventAt(source.body, loop.request);
    const iterator = protectedOperation(frame, source, at, new Stored(open, null), false);
    const owner = loop.source.save;
    if (owner === null) {
        return iterator.value;
    }
    // The collection can stand for the owner without a declaration. The iterator needs one.
    frame.homes.restore(owner);
    const home = frame.homes.value(owner);
    if (iterable.position !== home.position) {
        declare(frame, source, owner, new Stored(iterator.value, null));
        return home;
    }
    const install = frame.link.tree.addExpression(new Assign(home, iterator.value));
    frame.effect(install);
    return home;
}

export function request(frame: mut<Frame>, source: Source, loop: Walk, collection: Stored): Header {
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    const type = source.body.expression(loop.source.expression).type;
    const shape = source.layout.shapes.at(type);
    const direct = nativeElements(frame, source, loop, shape);
    const controlled = controlledRequest(frame, source, loop);
    const foreign = controlled && is<Producer>(protocol) && source.layout.outside.gives(type);
    const supply = foreign ? opened(frame, source, loop, collection.value) : collection.value;
    // A native loop reads its iterable once.
    const once = direct || is<Cursor<Use> | Scalars>(protocol) || (is<Producer>(protocol) && !controlled);
    const root = wholeBinding(source, loop.source);
    const lent =
        is<Elements>(protocol) &&
        is<Lend>(loop.source.access) &&
        root !== null &&
        source.body.binding(root).mode.owned();
    const stable = (lent || (controlled && !foreign && loop.source.save !== null)) && frame.link.tree.isName(supply);
    const sequence = once || stable ? supply : frame.keep(supply, "items");
    frame.enter();
    if (!controlled) {
        nativeRequest(frame, source, loop);
    }
    let index: Variable | null = null;
    let iterator: Id<Binding> | null = null;
    let test: ExpressionId | null = null;
    if (is<Cursor<Use>>(protocol)) {
        advanceCursor(frame, source, loop, protocol);
    } else if (controlled) {
        advance(frame, source, loop, sequence);
    } else if (direct) {
        iterator = frame.homes.name(loop.item);
        complete(frame, source, loop.deliver.point);
    } else if (is<Elements>(protocol)) {
        const native = protocol.index;
        const binding =
            native === null ? frame.link.tree.bindings.add(new Binding("index", 1)) : frame.homes.name(native);
        index = new Variable(binding, integer(frame.link.tree, 0));
        const i = reference(frame.link.tree, binding);
        const count = countOf(frame, source, type, sequence);
        test = binary(frame.link.tree, operatorLess, i, count);
        let base = sequence;
        let at = i;
        if (is<SliceShape>(shape) || (is<ListShape>(shape) && shape.packed)) {
            base = member(frame.link.tree, sequence, "data");
        }
        if (is<SliceShape>(shape)) {
            const start = member(frame.link.tree, sequence, "start");
            at = binary(frame.link.tree, operatorAdd, start, i);
        }
        if (frame.homes.key(loop.item) !== null) {
            deliver(frame, source, loop, new Stored(base, at));
        } else {
            const item = frame.link.tree.addExpression(new Element(base, at));
            deliver(frame, source, loop, new Stored(item, null));
        }
    } else if (is<Producer>(protocol) && !is<CopyValue>(loop.deliver.access) && plainItem(frame, source, loop)) {
        iterator = frame.homes.name(loop.item);
        complete(frame, source, loop.deliver.point);
    } else {
        iterator = frame.link.tree.bindings.add(new Binding("item", 1));
        let value = reference(frame.link.tree, iterator);
        if (is<Scalars>(protocol)) {
            let args = new IdList<Expression>();
            args.append(integer(frame.link.tree, 0));
            value = invokeMember(frame.link.tree, value, "codePointAt", args);
        }
        deliver(frame, source, loop, new Stored(value, null));
    }
    return new Header(sequence, iterator, index, test, controlled);
}
