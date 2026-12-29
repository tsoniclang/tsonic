import { exhausted, explicitWork, failed, completed, writeSignal } from "../cleanup/groups.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Protocol, Cursor, Elements, Producer, Scalars, type Traversal } from "@core/bodies/statements";
import { StatementRef } from "@core/bodies/structure";
import { type borrow, Error, is, type mut } from "@platform/core";
import { CopyValue, type ItemDelivery, type Suspension, type Use } from "@program/targets/control/events";
import { ArrayShape, ListShape, SliceShape } from "../../layout/model/shape.js";
import { Binding } from "../../tree/binding.js";
import { Element, type Expression } from "../../tree/expression.js";
import { operatorAwait, operatorEqual, operatorAdd, operatorLess } from "../../tree/operator.js";
import { Break, Finalized, ForOf, If, Protect, Repeat } from "../../tree/statement.js";
import { cell } from "../../layout/loans/forms.js";
import { copied, same } from "../adapters/helper.js";
import { complete } from "../cleanup/entries.js";
import { suspend, resume } from "../suspension/resume.js";
import { protectedOperation, writeUse } from "../expressions/expression.js";
import { eventAt } from "../frame/events.js";
import {
    unary,
    binary,
    type ExpressionId,
    integer,
    invokeMember,
    member,
    nothing,
    reference,
} from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Stored } from "../values/place.js";
import { countOf } from "../values/slice.js";
import { usedLabel } from "./exits.js";
import { declare } from "../frame/bindings.js";
import { loopBody } from "./statement.js";

export type Walk = Traversal<Use, Suspension, ItemDelivery>;

export function request(frame: mut<Frame>, source: Source, loop: Walk, collection: Stored): void {
    const target = loop.request.node;
    if (!is<StatementRef>(target)) {
        throw new Error("Traversal request outside its statement");
    }
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    const type = source.body.expression(loop.source.expression).type;
    const shape = source.layout.shapes.at(type);
    const dense = is<ArrayShape>(shape) ? !shape.packed : is<ListShape>(shape) && !shape.packed;
    const local = source.body.binding(loop.item);
    const direct =
        dense &&
        loop.deliver.sourceUnchanged &&
        is<Elements>(protocol) &&
        protocol.index === null &&
        frame.homes.key(loop.item) === null &&
        !local.mutable &&
        !cell(source.program.types, local) &&
        (!is<CopyValue>(loop.deliver.access) || same(source.layout, local.type));
    const sequence = direct || is<Cursor<Use>>(protocol) ? collection.value : frame.keep(collection.value, "items");
    const explicit = loop.close !== null && is<Cursor<Use>>(protocol);
    if (explicit) {
        frame.enter();
    }
    frame.enter();
    const at = eventAt(source.body, loop.request);
    const wait: borrow<Suspension | null> = loop.waiting;
    const controlled =
        is<Producer>(protocol) &&
        (loop.source.save !== null ||
            explicitWork(frame, source, at, failed) ||
            explicitWork(frame, source, at, completed) ||
            (wait !== null && explicitWork(frame, source, eventAt(source.body, wait.point), failed)));
    if (!controlled) {
        complete(frame, source, loop.request);
    }
    let index: Id<Binding> | null = null;
    let iterator: Id<Binding> | null = null;
    let test: ExpressionId | null = null;
    if (controlled) {
        advance(frame, source, loop, sequence);
    } else if (direct) {
        iterator = frame.homes.name(loop.item);
        complete(frame, source, loop.deliver.point);
    } else if (is<Elements>(protocol)) {
        const native = protocol.index;
        const binding = native === null ? frame.link.tree.bindings.add(new Binding("index")) : frame.homes.name(native);
        index = binding;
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
    } else if (is<Cursor<Use>>(protocol)) {
        const next = writeUse(frame, source, protocol.advance);
        const item = frame.keep(next.value, "next");
        const empty = nothing(frame.link.tree);
        const done = binary(frame.link.tree, operatorEqual, item, empty);
        frame.enter();
        frame.statement(new Break(null));
        const items = frame.leave();
        const end = frame.link.tree.block(items);
        frame.statement(new If(done, end, null));
        deliver(frame, source, loop, new Stored(item, next.key));
    } else {
        iterator = frame.link.tree.bindings.add(new Binding("item"));
        let value = reference(frame.link.tree, iterator);
        if (is<Scalars>(protocol)) {
            let args = new IdList<Expression>();
            args.append(integer(frame.link.tree, 0));
            value = invokeMember(frame.link.tree, value, "codePointAt", args);
        }
        deliver(frame, source, loop, new Stored(value, null));
    }
    loopBody(frame, source, target, loop.body);
    complete(frame, source, loop.onContinue);
    const body = frame.leave();
    const block = frame.link.tree.block(body);
    const name = usedLabel(frame, target, false);
    if (iterator !== null) {
        frame.statement(new ForOf(name, iterator, sequence, block, loop.waiting !== null));
    } else {
        frame.statement(new Repeat(name, test, null, block, index));
    }
    if (!controlled) {
        exhaust(frame, source, loop);
    }
    if (explicit) {
        const statements = frame.leave();
        const main = frame.link.tree.block(statements);
        frame.enter();
        close(frame, source, loop);
        const ends = frame.leave();
        const finalizer = frame.link.tree.block(ends);
        frame.statement(new Protect(main, new Finalized(finalizer)));
    }
    complete(frame, source, loop.onBreak);
}

export function deliver(frame: mut<Frame>, source: Source, loop: Walk, value: Stored): void {
    const type = source.body.binding(loop.item).type;
    const item = is<CopyValue>(loop.deliver.access)
        ? new Stored(copied(frame.link, source.layout, type, value.value), null)
        : value;
    declare(frame, source, loop.item, item);
    complete(frame, source, loop.deliver.point);
}

export function exhaust(frame: mut<Frame>, source: Source, loop: Walk): void {
    const event = eventAt(source.body, loop.exhausted);
    writeSignal(frame, source, event, exhausted, null);
}

export function close(frame: mut<Frame>, source: Source, loop: Walk): void {
    const release: borrow<Use | null> = loop.close;
    if (release !== null) {
        const result = writeUse(frame, source, release);
        frame.effect(result.value);
    }
}

function advance(frame: mut<Frame>, source: Source, loop: Walk, sequence: ExpressionId): void {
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
