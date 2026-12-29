import type { Protocol, StatementKind } from "@core/bodies/statements";
import type { Event, Outcome } from "@program/targets/control/events";
import type { Fault } from "@types/domains/operators";
import type { List } from "@platform/list";
import { rowAt, rowCount } from "@platform/list";
import { BoundCheck, Path } from "@program/targets/control/events";
import { Ordered } from "@program/targets/control/cleanup";
import { AsyncSequence } from "@program/targets/control/bodies";
import { Elements, Scalars, Producer } from "@core/bodies/statements";
import { eventAt, outcomesAt } from "../frame/events.js";
import { mark } from "../frame/frame.js";
import { writeUse } from "../expressions/expression.js";
import { checkBound } from "../expressions/places.js";
import { replace as replaceValue } from "./stores.js";
import { request, exhaust, close, deliver } from "./iteration.js";
import { operation } from "../values/number.js";
import { applyChanges } from "../cleanup/ends.js";
import { enterCleanup } from "../cleanup/entries.js";
import { suffix } from "../cleanup/ordered.js";
import { depart } from "./exits.js";
import { distinct } from "../../tree/item.js";
import { Type } from "../../tree/type.js";
import { FieldAccess, Reference, Syntax } from "../../tree/expression.js";
import { Assign, BlockStatement, Declare as NativeDeclare, Evaluate as NativeEvaluate, If, Case, Switch,
    While, For, ForEach, Try, Return, Raise, Break, Continue, Yield } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { StatementRef } from "@core/bodies/structure";
import {
    Sequence,
    Evaluate,
    Declare,
    Destructure,
    PatternCheck,
    Store,
    Update,
    Split,
    Branch,
    Choose,
    Loop,
    Traversal,
    Protected,
    ReturnValue,
    ThrowValue,
    BreakLoop,
    ContinueLoop,
    CloseBody,
    Offer,
} from "@core/bodies/statements";
import type { Use, ItemDelivery, Suspension } from "@program/targets/control/events";

export function writeStatement(frame: mut<Frame>, source: Source, id: StatementRef): void {
    const entry = source.body.statement(id);
    const previous = frame.line;
    frame.line = mark(source.program, source.layout.sourceRoot, entry.site);
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = entry.kind;
    if (is<Sequence>(node)) {
        writeSequence(frame, source, id, node);
    } else if (is<Evaluate<Use>>(node)) {
        writeEvaluate(frame, source, id, node);
    } else if (is<Declare<Use>>(node)) {
        writeDeclare(frame, source, id, node);
    } else if (is<Destructure<Use>>(node)) {
        writeDestructure(frame, source, id, node);
    } else if (is<PatternCheck<Use>>(node)) {
        writePatternCheck(frame, source, id, node);
    } else if (is<Store<Use>>(node)) {
        writeStore(frame, source, id, node);
    } else if (is<Update<Use>>(node)) {
        writeUpdate(frame, source, id, node);
    } else if (is<Split<Use>>(node)) {
        writeSplit(frame, source, id, node);
    } else if (is<Branch<Use>>(node)) {
        writeBranch(frame, source, id, node);
    } else if (is<Choose<Use>>(node)) {
        writeChoose(frame, source, id, node);
    } else if (is<Loop<Use>>(node)) {
        writeLoop(frame, source, id, node);
    } else if (is<Traversal<Use, Suspension, ItemDelivery>>(node)) {
        writeTraversal(frame, source, id, node);
    } else if (is<Protected>(node)) {
        writeProtected(frame, source, id, node);
    } else if (is<ReturnValue<Use>>(node)) {
        writeReturnValue(frame, source, id, node);
    } else if (is<ThrowValue<Use>>(node)) {
        writeThrowValue(frame, source, id, node);
    } else if (is<BreakLoop>(node)) {
        writeBreakLoop(frame, source, id, node);
    } else if (is<ContinueLoop>(node)) {
        writeContinueLoop(frame, source, id, node);
    } else if (is<CloseBody>(node)) {
        writeCloseBody(frame, source, id, node);
    } else if (is<Offer<Use, Suspension>>(node)) {
        writeOffer(frame, source, id, node);
    } else {
        throw new Error("Unknown selected statement");
    }
    frame.line = previous;
}

export function writeSequence(frame: mut<Frame>, source: Source, id: StatementRef, node: Sequence): void {
    const region = rowAt(source.cleanup.regions, node.scope.position);
    if (region !== null) {
        for (let i: uint32 = 0; i < rowCount(region.initial); i += 1) {
            const flag = rowAt(region.initial, i);
            const guard = flag.guard;
            const home = frame.temporary(new Type("bool"), "live");
            frame.guards.set(`${guard.scope.position}.${guard.position}`, home);
            const initial = frame.add(new Syntax([flag.value ? "true" : "false"], []));
            frame.emit(new NativeDeclare(home, initial, false));
        }
    }
    applyChanges(frame, source, eventAt(source.body, node.enter).changes);
    const ordered = region !== null && is<Ordered>(region.form) && rowCount(region.form.ends) !== 0;
    const block = frame.routine.child();
    if (ordered) {
        frame.protectedScopes.insert(node.scope.position);
        frame.routine.enter(block);
    }
    for (let i: uint32 = 0; i < rowCount(node.children); i += 1) {
        const item = rowAt(node.children, i);
        if (is<Sequence>(source.body.statement(item).kind)) {
            const inner = child(frame, source, item);
            frame.emit(new BlockStatement(inner));
        } else {
            writeStatement(frame, source, item);
        }
    }
    const exit = eventAt(source.body, node.fallthrough);
    if (exit.reachable) {
        applyChanges(frame, source, exit.changes);
        const result: borrow<Outcome | null> = outcomesAt(exit, frame.context).completed;
        if (is<Path>(result)) {
            depart(frame, source, result.transfer);
        }
    }
    if (ordered && region !== null && is<Ordered>(region.form)) {
        frame.routine.leave();
        frame.protectedScopes.remove(node.scope.position);
        const finalizer = frame.routine.child();
        frame.routine.enter(finalizer);
        suffix(frame, source, region.form, 0);
        frame.routine.leave();
        frame.emit(new Try(block, null, null, finalizer));
    }
}

export function writeEvaluate(frame: mut<Frame>, source: Source, id: StatementRef, node: Evaluate<Use>): void {
    const result = writeUse(frame, source, node.value);
    frame.emit(new NativeEvaluate(result));
}

export function writeDeclare(frame: mut<Frame>, source: Source, id: StatementRef, node: Declare<Use>): void {
    const initial: borrow<Use | null> = node.initial;
    const home = frame.homes.local(node.binding);
    const value = initial === null ? null : writeUse(frame, source, initial);
    frame.emit(new NativeDeclare(home, value, false));
    applyChanges(frame, source, eventAt(source.body, node.complete).changes);
}

export function writeDestructure(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    node: Destructure<Use>,
): void {
    const input = writeUse(frame, source, node.source);
    const base = frame.keep(input);
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const item = rowAt(node.parts, i);
        const field = item.field;
        const selector: borrow<Use | null> = item.selector;
        const target = item.binding;
        const index = selector === null ? null : writeUse(frame, source, selector);
        if (target !== null) {
            const home = frame.homes.local(target);
            const owner = frame.routine.expressionTypes[input].keyword;
            let value: uint32;
            if (item.rest) {
                value = frame.add(new Syntax(["", `[${i}..]`], [base]));
            } else if (field !== null) {
                value = frame.add(new FieldAccess(base, owner, field));
            } else if (index !== null) {
                value = frame.add(new Syntax(["", "[(int)", "]"], [base, index]));
            } else {
                value = frame.add(new Syntax(["", `[${i}]`], [base]));
            }
            frame.emit(new NativeDeclare(home, value, false));
        }
        applyChanges(frame, source, eventAt(source.body, item.acquire).changes);
    }
    applyChanges(frame, source, eventAt(source.body, node.complete).changes);
}

export function writePatternCheck(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    node: PatternCheck<Use>,
): void {
    const length = writeUse(frame, source, node.limit);
    const check: borrow<Fault | BoundCheck | null> = eventAt(source.body, node.check).check;
    if (is<BoundCheck>(check)) {
        const index = frame.add(new Syntax([`${node.index}U`], []));
        checkBound(frame, source, check, index, length);
    }
}

export function writeStore(frame: mut<Frame>, source: Source, id: StatementRef, node: Store<Use>): void {
    const target = writeUse(frame, source, node.place);
    const condition = node.condition;
    const block = frame.routine.child();
    if (condition !== null) {
        applyChanges(frame, source, eventAt(source.body, condition.old).changes);
        const decision = condition.presence ? frame.add(new Syntax(["", ".Tag != 0"], [target])) : target;
        const test = condition.when ? decision : frame.add(new Syntax(["!(", ")"], [decision]));
        frame.emit(new If(test, block, null));
        frame.routine.enter(block);
    }
    const value = writeUse(frame, source, node.value);
    replaceValue(frame, source, node, target, value);
    if (condition !== null) {
        frame.routine.leave();
    }
}

export function writeUpdate(frame: mut<Frame>, source: Source, id: StatementRef, node: Update<Use>): void {
    const target = writeUse(frame, source, node.place);
    const previous = frame.type;
    frame.type = frame.routine.expressionTypes[target];
    const left = frame.keep(target);
    applyChanges(frame, source, eventAt(source.body, node.old).changes);
    const right = writeUse(frame, source, node.right);
    const value = operation(frame, node.operation, left, right);
    applyChanges(frame, source, eventAt(source.body, node.compute).changes);
    replaceValue(frame, source, node, target, value);
    frame.type = previous;
}

export function writeSplit(frame: mut<Frame>, source: Source, id: StatementRef, node: Split<Use>): void {
    const input = writeUse(frame, source, node.source);
    const at = writeUse(frame, source, node.at);
    const middle = frame.keep(at);
    const left = frame.homes.local(node.left);
    const right = frame.homes.local(node.right);
    applyChanges(frame, source, eventAt(source.body, node.begin).changes);
    const before = frame.add(new Syntax(["", "[..(int)", "]"], [input, middle]));
    const after = frame.add(new Syntax(["", "[(int)", "..]"], [input, middle]));
    frame.emit(new NativeDeclare(left, before, false));
    frame.emit(new NativeDeclare(right, after, false));
    applyChanges(frame, source, eventAt(source.body, node.end).changes);
}

export function writeBranch(frame: mut<Frame>, source: Source, id: StatementRef, node: Branch<Use>): void {
    const condition = writeUse(frame, source, node.test);
    const yes = child(frame, source, node.yes);
    const other = node.no;
    const no = other === null ? null : child(frame, source, other);
    frame.emit(new If(condition, yes, no));
}

export function writeChoose(frame: mut<Frame>, source: Source, id: StatementRef, node: Choose<Use>): void {
    const subject = writeUse(frame, source, node.subject);
    let cases: Case[] = [];
    frame.switches.push(frame.loops.len());
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        let keys: uint32[] = [];
        for (let j: uint32 = 0; j < rowCount(arm.keys); j += 1) {
            keys.push(writeUse(frame, source, rowAt(arm.keys, j)));
        }
        const guard: borrow<Use | null> = arm.guard;
        const test = guard === null ? null : writeUse(frame, source, guard);
        const body = child(frame, source, arm.body);
        cases.push(new Case(move(keys), body, false, test));
    }
    const miss = node.miss;
    if (miss !== null) {
        const body = child(frame, source, miss);
        cases.push(new Case([], body, true, null));
    }
    frame.switches.pop();
    frame.emit(new Switch(subject, move(cases)));
}

export function writeLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: Loop<Use>): void {
    const initial = node.initial;
    if (initial !== null) {
        writeStatement(frame, source, initial);
    }
    const check = frame.routine.child();
    frame.routine.enter(check);
    const test: borrow<Use | null> = node.test;
    const condition = test === null ? frame.add(new Syntax(["true"], [])) : writeUse(frame, source, test);
    frame.routine.leave();
    const body = frame.routine.child();
    frame.loops.push(id.position);
    frame.loopBlocks.push(body);
    frame.routine.enter(body);
    const expanded = frame.routine.blocks[check].nodes.len() !== 0;
    if (expanded && !node.testAfterBody) {
        testInBody(frame, check, condition);
    }
    writeStatement(frame, source, node.body);
    const step = node.step;
    if (step !== null) {
        writeStatement(frame, source, step);
    }
    if (expanded && node.testAfterBody) {
        testInBody(frame, check, condition);
    }
    frame.routine.leave();
    frame.loops.pop();
    frame.loopBlocks.pop();
    const actual = expanded ? frame.add(new Syntax(["true"], [])) : condition;
    frame.emit(new While(actual, body, node.testAfterBody));
}

export function writeTraversal(frame: mut<Frame>, source: Source, id: StatementRef, node: Traversal<Use, Suspension, ItemDelivery>): void {
    const collection = writeUse(frame, source, node.source);
    const body = frame.routine.child();
    const item = frame.homes.local(node.item);
    const protocol: borrow<Protocol<Use>> = node.protocol;
    const unchanged = node.deliver.sourceUnchanged;
    const element = source.body.binding(node.item);
    const each = unchanged && !element.storage.addressRequired && !element.mode.mutable() &&
        ((is<Elements>(protocol) && protocol.index === null) || is<Scalars>(protocol) || is<Producer>(protocol));
    frame.loops.push(id.position);
    frame.loopBlocks.push(body);
    if (each) {
        frame.routine.enter(body);
        applyChanges(frame, source, eventAt(source.body, node.deliver.point).changes);
        writeStatement(frame, source, node.body);
        frame.routine.leave();
        frame.emit(new ForEach(item, collection, body, node.waiting !== null));
    } else if (is<Elements>(protocol)) {
        const supplied = protocol.index;
        const cursor = supplied === null ? frame.temporary(new Type("uint"), "index") : frame.homes.local(supplied);
        const name = frame.routine.variables[cursor].name;
        const zero = frame.add(new Syntax([`uint ${name} = 0`], []));
        const index = frame.add(new Reference(cursor));
        const condition = frame.add(new Syntax(["", " < ", ".Length"], [index, collection]));
        const advance = frame.add(new Syntax(["", "++"], [index]));
        frame.routine.enter(body);
        const value = frame.add(new Syntax(["", "[(int)", "]"], [collection, index]));
        deliver(frame, source, node, value);
        writeStatement(frame, source, node.body);
        frame.routine.leave();
        frame.emit(new For(zero, condition, advance, body));
    } else {
        const producer = frame.keep(collection);
        const scope = frame.routine.child();
        frame.routine.enter(scope);
        const more = request(frame, source, node, producer);
        frame.routine.enter(body);
        const value = frame.add(new Syntax(["", ".Current"], [producer]));
        deliver(frame, source, node, value);
        writeStatement(frame, source, node.body);
        frame.routine.leave();
        frame.emit(new While(more, body, false));
        exhaust(frame, source, node);
        frame.routine.leave();
        const finalizer = frame.routine.child();
        frame.routine.enter(finalizer);
        close(frame, source, node, producer);
        frame.routine.leave();
        frame.emit(new Try(scope, null, null, finalizer));
    }
    frame.loops.pop();
    frame.loopBlocks.pop();
}

export function writeProtected(frame: mut<Frame>, source: Source, id: StatementRef, node: Protected): void {
    const body = child(frame, source, node.body);
    const handler = node.handler;
    const error = handler === null ? null : handler.error;
    const fault = error === null ? null : frame.homes.local(error);
    const caught = handler === null ? null : child(frame, source, handler.body);
    const last = node.finalizer;
    const finalizer = last === null ? null : child(frame, source, last);
    frame.emit(new Try(body, fault, caught, finalizer));
}

export function writeReturnValue(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    node: ReturnValue<Use>,
): void {
    const value: borrow<Use | null> = node.value;
    const index = value === null ? null : writeUse(frame, source, value);
    leaving(frame, source, id);
    frame.emit(new Return(index, !source.body.signature.result.mode.owned()));
}

export function writeThrowValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ThrowValue<Use>): void {
    const value = writeUse(frame, source, node.error);
    leaving(frame, source, id);
    frame.emit(new Raise(value));
}

export function writeBreakLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: BreakLoop): void {
    leaving(frame, source, id);
    const label = loopLabel(frame, node.loop, true);
    frame.emit(new Break(label));
}

export function writeContinueLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: ContinueLoop): void {
    leaving(frame, source, id);
    const label = loopLabel(frame, node.loop, false);
    frame.emit(new Continue(label));
}

export function writeCloseBody(frame: mut<Frame>, source: Source, id: StatementRef, node: CloseBody): void {
    leaving(frame, source, id);
    frame.emit(new Yield(null));
}

export function writeOffer(frame: mut<Frame>, source: Source, id: StatementRef, node: Offer<Use, Suspension>): void {
    const value = writeUse(frame, source, node.value);
    applyChanges(frame, source, eventAt(source.body, node.transfer).changes);
    if (node.delegated) {
        const item = frame.temporary(frame.routine.expressionTypes[value], "item");
        const body = frame.routine.child();
        frame.routine.enter(body);
        const element = frame.add(new Reference(item));
        frame.emit(new Yield(element));
        frame.routine.leave();
        frame.emit(new ForEach(item, value, body, is<AsyncSequence>(source.body.form)));
    } else {
        frame.emit(new Yield(value));
    }
    applyChanges(frame, source, eventAt(source.body, node.waiting.resume).changes);
}

export function child(frame: mut<Frame>, source: Source, id: StatementRef): uint32 {
    const block = frame.routine.child();
    frame.routine.enter(block);
    writeStatement(frame, source, id);
    frame.routine.leave();
    return block;
}

function loopLabel(frame: mut<Frame>, loop: StatementRef, breaking: boolean): string {
    let i = frame.loops.len();
    while (i !== 0) {
        i -= 1;
        if (frame.loops[i] !== loop.position) {
            continue;
        }
        const count = frame.switches.len();
        const intercepted = breaking && count !== 0 && frame.switches[count - 1] > i;
        if (!intercepted && i + 1 === frame.loops.len()) {
            return "";
        }
        const block = frame.loopBlocks[i];
        if (frame.routine.blocks[block].label.isEmpty()) {
            const name = distinct("outer", frame.routine.taken);
            frame.routine.blocks[block].label = name;
        }
        return frame.routine.blocks[block].label;
    }
    throw new Error("Loop exit outside its target");
}

function testInBody(frame: mut<Frame>, block: uint32, test: uint32): void {
    frame.routine.appendPrefix(block);
    const stop = frame.routine.child();
    frame.routine.enter(stop);
    frame.emit(new Break(""));
    frame.routine.leave();
    const failed = frame.add(new Syntax(["!(", ")"], [test]));
    frame.emit(new If(failed, stop, null));
}

function leaving(frame: mut<Frame>, source: Source, id: StatementRef): void {
    const events: borrow<List<Event>> = source.body.statement(id).events;
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (event.reachable) {
            const outcome: borrow<Outcome | null> = outcomesAt(event, frame.context).left;
            if (is<Path>(outcome)) {
                enterCleanup(frame, source, outcome.transfer, null);
                return;
            }
        }
    }
}
