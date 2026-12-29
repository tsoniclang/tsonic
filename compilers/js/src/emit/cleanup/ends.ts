import { BindingRef, samePoint } from "@core/bodies/structure";
import type { Sequence } from "@core/bodies/statements";
import type { Fault } from "@types/domains/operators";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { editRow, type List, rowAt, rowCount } from "@platform/list";
import type { SourceSite } from "@program/rows/program";
import { type End, EndOffer, EndRange, EndValue } from "@program/targets/control/cleanup";
import { BoundCheck, type Change, type Guard } from "@program/targets/control/events";
import { Binding } from "../../tree/binding.js";
import { Assign, type Expression } from "../../tree/expression.js";
import { TruthLiteral } from "../../tree/literal.js";
import { operatorNot } from "../../tree/operator.js";
import { Constant, If, Variable } from "../../tree/statement.js";
import { runtimeCutList } from "../../runtime/catalog.js";

import { Closed } from "../frame/closed.js";
import { eventAt } from "../frame/events.js";
import { type ExpressionId, reference, unary } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { coordinate, content, placeAddress } from "../values/place.js";
import { endAction, released } from "./release.js";

export function initialize(frame: mut<Frame>, source: Source): void {
    for (let position: uint32 = 0; position < rowCount(source.cleanup.regions); position += 1) {
        const region = rowAt(source.cleanup.regions, position);
        if (region === null) {
            continue;
        }
        for (let i: uint32 = 0; i < rowCount(region.initial); i += 1) {
            const initial = rowAt(region.initial, i);
            const id = frame.link.tree.bindings.add(new Binding("live"));
            frame.guards.insert(initial.guard.scope.position, initial.guard.position, id.position);
            const value = region.enter === null ? frame.link.tree.addExpression(new TruthLiteral(initial.value)) : null;
            frame.statement(new Variable(id, value));
        }
    }
}

export function activate(frame: mut<Frame>, source: Source, node: Sequence): void {
    const region = rowAt(source.cleanup.regions, node.scope.position);
    if (region === null || region.enter === null || !samePoint(region.enter, node.enter)) {
        return;
    }
    for (let i: uint32 = 0; i < rowCount(region.initial); i += 1) {
        const initial = rowAt(region.initial, i);
        const target = flag(frame, initial.guard);
        const value = frame.link.tree.addExpression(new TruthLiteral(initial.value));
        const write = frame.link.tree.addExpression(new Assign(target, value));
        frame.effect(write);
    }
}

function flag(frame: mut<Frame>, guard: Guard): ExpressionId {
    const id = frame.guards.lookup(guard.scope.position, guard.position);
    if (id === null) {
        throw new Error("Missing native lifetime guard");
    }
    return reference(frame.link.tree, new Id<Binding>(id));
}

export function capture(frame: mut<Frame>, guard: Guard): void {
    const id = frame.link.tree.bindings.add(new Binding("wasLive"));
    const value = flag(frame, guard);
    frame.statement(new Constant(id, value));
    const top = rowCount(frame.samples) - 1;
    editRow(frame.samples, top).insert(guard.scope.position, guard.position, id.position);
}

export function sampled(frame: mut<Frame>, guard: Guard): ExpressionId {
    const count = rowCount(frame.samples);
    if (count === 0) {
        return flag(frame, guard);
    }
    const id = rowAt(frame.samples, count - 1).lookup(guard.scope.position, guard.position);
    return id === null ? flag(frame, guard) : reference(frame.link.tree, new Id<Binding>(id));
}

export function applyChanges(frame: mut<Frame>, changes: List<Change>): void {
    let tests = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
        const unless = rowAt(changes, i).unless;
        if (unless !== null) {
            const value = sampled(frame, unless);
            tests.append(frame.keep(value, "except"));
        }
    }
    let next: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
        const change = rowAt(changes, i);
        const dest = flag(frame, change.guard);
        const value = frame.link.tree.addExpression(new TruthLiteral(change.value));
        const write = frame.link.tree.addExpression(new Assign(dest, value));
        if (change.unless === null) {
            frame.effect(write);
        } else {
            const test = unary(frame.link.tree, operatorNot, tests.at(next));
            next += 1;
            frame.enter();
            frame.effect(write);
            const result = frame.leave();
            const yes = frame.link.tree.block(result);
            frame.statement(new If(test, yes, null));
        }
    }
}

export function nativeEnd(frame: Frame, source: Source, work: End): boolean {
    if (!is<EndValue>(work) || work.hook !== null) {
        return true;
    }
    const producer = frame.delegated;
    const root = work.value.root;
    if (
        producer !== null &&
        is<BindingRef>(root) &&
        root.position === producer.position &&
        rowCount(work.value.path) === 0
    ) {
        return false;
    }
    return source.layout.releasing.has(work.type);
}

export function writeEnd(frame: mut<Frame>, source: Source, work: End, site: SourceSite): void {
    const mark = frame.link.tree.current;
    frame.link.from(source.program, site);
    const types = new Closed(source.program, source.layout, frame.executor);
    let result: ExpressionId;
    if (is<EndValue>(work)) {
        const address = placeAddress(frame, source, work.value);
        const value = content(frame.link.tree, address);
        result = released(frame.link, types, work.type, value);
    } else if (is<EndRange>(work)) {
        const bounds: borrow<Fault | BoundCheck | null> = eventAt(source.body, work.bounds).check;
        if (!is<BoundCheck>(bounds)) {
            throw new Error("Shortening without selected interval");
        }
        let inputs = new IdList<Expression>();
        inputs.append(frame.homes.value(work.source));
        inputs.append(coordinate(frame, source, bounds.index));
        inputs.append(endAction(frame.link, types, work.element));
        result = frame.link.invoke(runtimeCutList, inputs);
    } else if (is<EndOffer>(work)) {
        const type = source.body.binding(work.value).type;
        result = released(frame.link, types, type, frame.homes.value(work.value));
    } else {
        throw new Error("Physical release in a GC-only projection");
    }
    frame.effect(result);
    frame.link.tree.from(mark);
}
