import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Protocol, Cursor, Elements, Scalars, type Traversal } from "@core/bodies/statements";
import { StatementRef } from "@core/bodies/structure";
import { type borrow, Error, is, type mut } from "@platform/core";
import { CopyValue, type ItemDelivery, type Suspension, type Use } from "@program/targets/control/events";
import { ArrayShape, ListShape, SliceShape } from "../../layout/model/shape.js";
import { Binding } from "../../tree/binding.js";
import { Element, type Expression } from "../../tree/expression.js";
import { operatorAdd, operatorLess, operatorNot } from "../../tree/operator.js";
import { Break, Finalized, ForOf, If, Protect, Repeat } from "../../tree/statement.js";
import { cell } from "../../layout/loans/forms.js";
import { copied, same } from "../adapters/helper.js";
import { applyChanges } from "../cleanup/ends.js";
import { onExit } from "../cleanup/entries.js";
import { writeUse } from "../expressions/expression.js";
import { named } from "../frame/bindings.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { binary, type ExpressionId, integer, invokeMember, member, reference, unary } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Stored } from "../values/place.js";
import { countOf } from "../values/slice.js";
import { usedLabel } from "./exits.js";
import { declare, writeStatement } from "./statement.js";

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
        !cell(local) &&
        (!is<CopyValue>(loop.deliver.access) || same(source.layout, local.type));
    const sequence = direct ? collection.value : frame.keep(collection.value, "items");
    const explicit = loop.close !== null && is<Cursor<Use>>(protocol);
    if (explicit) {
        frame.enter();
    }
    frame.enter();
    applyChanges(frame, eventAt(source.body, loop.request).changes);
    let index: Id<Binding> | null = null;
    let iterator: Id<Binding> | null = null;
    let test: ExpressionId | null = null;
    if (direct) {
        iterator = named(frame.link, frame.homes.base(loop.item));
        applyChanges(frame, eventAt(source.body, loop.deliver.point).changes);
    } else if (is<Elements>(protocol)) {
        const native = protocol.index;
        const binding =
            native === null
                ? frame.link.tree.bindings.add(new Binding("index"))
                : named(frame.link, frame.homes.base(native));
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
            const item = frame.link.tree.expressions.add(new Element(base, at));
            deliver(frame, source, loop, new Stored(item, null));
        }
    } else if (is<Cursor<Use>>(protocol)) {
        const next = writeUse(frame, source, protocol.advance);
        const item = frame.keep(next.value, "next");
        const done = unary(frame.link.tree, operatorNot, item);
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
    writeStatement(frame, source, loop.body);
    applyChanges(frame, eventAt(source.body, loop.onContinue).changes);
    const body = frame.leave();
    const block = frame.link.tree.block(body);
    const name = usedLabel(frame, target);
    if (iterator !== null) {
        frame.statement(new ForOf(name, iterator, sequence, block, loop.waiting !== null));
    } else {
        frame.statement(new Repeat(name, test, null, block, index));
    }
    exhaust(frame, source, loop);
    if (explicit) {
        const statements = frame.leave();
        const main = frame.link.tree.block(statements);
        frame.enter();
        close(frame, source, loop);
        const ends = frame.leave();
        const finalizer = frame.link.tree.block(ends);
        frame.statement(new Protect(main, new Finalized(finalizer)));
    }
    applyChanges(frame, eventAt(source.body, loop.onBreak).changes);
}

export function deliver(frame: mut<Frame>, source: Source, loop: Walk, value: Stored): void {
    const type = source.body.binding(loop.item).type;
    const item = is<CopyValue>(loop.deliver.access)
        ? new Stored(copied(frame.link, source.layout, type, value.value), null)
        : value;
    declare(frame, source, loop.item, item);
    applyChanges(frame, eventAt(source.body, loop.deliver.point).changes);
}

export function exhaust(frame: mut<Frame>, source: Source, loop: Walk): void {
    const event = eventAt(source.body, loop.exhausted);
    if (event.reachable) {
        applyChanges(frame, event.changes);
        const outcomes = outcomesAt(event, frame.context, source.cleanup);
        onExit(frame, source, outcomes.exhausted);
    }
}

export function close(frame: mut<Frame>, source: Source, loop: Walk): void {
    const release: borrow<Use | null> = loop.close;
    if (release !== null) {
        const result = writeUse(frame, source, release);
        frame.effect(result.value);
    }
}
