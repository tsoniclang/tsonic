import { retainedLoan } from "../../layout/loan.js";
import { protectedValue } from "../expressions/calls.js";
import { kindNever, kindVoid } from "@types/domains/domains";
import { emitOffer } from "../suspension/close.js";
import { declareGuards, completedAt, completeAt } from "../cleanup/entries.js";
import { BoundCheck, MoveValue, Impossible, Outcomes } from "@program/targets/control/events";
import { armType } from "../../layout/shape.js";
import { FunctionValue, type ExpressionKind } from "@core/bodies/expressions";
import { StatementRef, Enter, samePoint } from "@core/bodies/structure";
import { checkBound, finishValue, observe } from "../expressions/places.js";
import { sliceOf, enumerate, extentOf, elementOf } from "../values/array.js";
import type { ConstantId } from "@core/storage/constant";
import { constantOperand } from "../values/constant.js";
import { Assign, LocalFunction, Label, Goto } from "../../tree/statement.js";
import type { Fault } from "@types/domains/operators";
import { type List, rowAt, rowCount } from "@platform/list";
import { Ordered } from "@program/targets/control/cleanup";
import { deliverValue, writeUnionLoan, unionRead } from "../values/union.js";
import { signalFailed, type Invocation, Task, SequenceBody, AsyncSequence } from "@program/targets/control/bodies";
import { eventAt, decisionAt, nativeAt } from "../frame/events.js";
import { type Frame, mark, discard } from "../frame/frame.js";
import { writeExpression, writeUse, writeInto, writeStoredLoan, finishNever } from "../expressions/expression.js";
import { storePlace, replace as replaceValue } from "./stores.js";
import { testInBody, request, exhaust, close, implicitLeave, nativeRequest, cursorItem } from "./iteration.js";
import { appendTail, collectTail, deliver, retainLocal, traversalElement, traversalSource } from "./iteration.js";
import { operation } from "../values/number.js";
import { protectedStarts, suffix } from "../cleanup/ordered.js";
import { leaving, overriding, nativeFinally, writeFallthrough, loopExit, protectedRegion } from "./exits.js";
import { Type } from "../../tree/type.js";
import { type Expression, FieldAccess, Reference, Syntax, AsyncReader } from "../../tree/expression.js";
import {
    BlockStatement,
    Declare as NativeDeclare,
    Evaluate as NativeEvaluate,
    If,
    Case,
    Switch,
    While,
    For,
    ForEach,
    Try,
    Return,
    Raise,
    Break,
    Yield,
} from "../../tree/statement.js";
import type { Source } from "../frame/source.js";
import {
    type Arm,
    Cursor,
    Elements,
    Scalars,
    Producer,
    type Protocol,
    type StatementKind,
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
    if (!entry.reachable) {
        return;
    }
    const previous = frame.line;
    const site = frame.site;
    frame.site = entry.site;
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
    frame.site = site;
}

export function writeSequence(frame: mut<Frame>, source: Source, id: StatementRef, node: Sequence): void {
    const region = rowAt(source.cleanup.regions, node.scope.position);
    if (region !== null && region.enter !== null && rowCount(region.initial) !== 0) {
        declareGuards(frame, region);
    }
    const unopened = frame.routine.unopened;
    if (unopened !== null && is<SequenceBody>(source.body.form) && id.position === source.body.root.position) {
        const interrupted = frame.add(new Syntax(["Interrupted"], []));
        frame.emit(new If(interrupted, unopened, null));
    }
    completeAt(frame, source, node.enter);
    const starts: (Enter | StatementRef)[] =
        region !== null && is<Ordered>(region.form) ? protectedStarts(region.form) : [];
    let blocks: uint32[] = [];
    let limits: uint32[] = [];
    let remaining = starts.len();
    let visit: uint32 = 0;
    while (true) {
        const stop = remaining;
        while (remaining !== 0) {
            const start = starts[remaining - 1];
            if (is<Enter>(start)) {
                if (visit !== 0) {
                    break;
                }
            } else if (visit === 0 || rowAt(node.children, visit - 1).position !== start.position) {
                break;
            }
            remaining -= 1;
        }
        if (remaining !== stop) {
            const block = frame.routine.child();
            blocks.push(block);
            limits.push(stop);
            frame.protectedScopes.insert(node.scope.position);
            frame.routine.enter(block);
        }
        if (visit === rowCount(node.children)) {
            break;
        }
        writeStatement(frame, source, rowAt(node.children, visit));
        visit += 1;
    }
    const exit = eventAt(source.body, node.fallthrough);
    if (exit.reachable) {
        writeFallthrough(frame, source, id, exit);
    }
    if (blocks.len() !== 0 && region !== null && is<Ordered>(region.form)) {
        frame.protectedScopes.remove(node.scope.position);
        let depth = blocks.len();
        while (depth !== 0) {
            depth -= 1;
            frame.routine.leave();
            const finalizer = frame.routine.child();
            frame.routine.enter(finalizer);
            suffix(frame, source, region.form, remaining, limits[depth]);
            frame.routine.leave();
            frame.emit(new Try(blocks[depth], null, null, finalizer));
            remaining = limits[depth];
        }
    }
}

export function writeEvaluate(frame: mut<Frame>, source: Source, id: StatementRef, node: Evaluate<Use>): void {
    const result = writeUse(frame, source, node.value);
    if (!eventAt(source.body, node.value.observe).reachable || !eventAt(source.body, node.value.handoff).reachable) {
        finishNever(frame, result);
        return;
    }
    discard(frame, result);
}

export function writeDeclare(frame: mut<Frame>, source: Source, id: StatementRef, node: Declare<Use>): void {
    const initial: borrow<Use | null> = node.initial;
    if (initial !== null && !eventAt(source.body, initial.observe).reachable) {
        const operation = writeUse(frame, source, initial);
        finishNever(frame, operation);
        return;
    }
    const home = frame.homes.local(node.binding);
    const method = frame.homes.functions.get(node.binding.position);
    if (method !== null && initial !== null) {
        const declaration = new LocalFunction(method);
        const expression = source.body.expression(initial.expression);
        const closure: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
        if (!is<FunctionValue<Use>>(closure)) {
            throw new Error("Expected a local closure initializer");
        }
        for (let i: uint32 = 0; i < rowCount(closure.captures); i += 1) {
            writeUse(frame, source, rowAt(closure.captures, i));
        }
        frame.emit(move(declaration));
        completeAt(frame, source, closure.complete);
        completeAt(frame, source, initial.observe);
    } else {
        const type = frame.routine.variables[home].type;
        const binding = source.body.binding(node.binding);
        if (
            initial !== null &&
            retainedLoan(binding.storage) &&
            !frame.routine.variables[home].mode.isEmpty() &&
            (initial.save === null || initial.save.position !== node.binding.position)
        ) {
            const loan = writeStoredLoan(frame, source, initial);
            retainLocal(frame, home, loan);
            completeAt(frame, source, node.complete);
            return;
        }
        let value: uint32 | null = null;
        if (initial !== null) {
            if (type.keyword === "global::Tsonic.Runtime.UnionLoan") {
                value = writeUnionLoan(frame, source, initial);
            } else {
                value = writeInto(frame, source, initial, binding.type);
            }
        } else if (binding.mode.owned() && source.layout.shapes.selected.facts.hasDuty(binding.type)) {
            value = frame.add(new Syntax(["default"], []));
        }
        if (initial === null || initial.save === null || initial.save.position !== node.binding.position) {
            let declaration = new NativeDeclare(home, value, false);
            if (initial !== null && frame.routine.variables[home].mode === "in ") {
                declaration.materialized =
                    initial.save === null && source.body.expression(initial.expression).place === null;
            }
            frame.emit(move(declaration));
        }
    }
    completeAt(frame, source, node.complete);
}

export function writeDestructure(frame: mut<Frame>, source: Source, id: StatementRef, node: Destructure<Use>): void {
    const input = writeUse(frame, source, node.source);
    const base = node.source.save === null ? frame.keep(input) : input;
    const owner = frame.routine.expressionTypes[base];
    const count = node.count;
    if (count !== null) {
        const size = extentOf(frame, base);
        frame.emit(new NativeDeclare(frame.homes.local(count), size, false));
    }
    const skipped = node.skipped;
    if (skipped !== null) {
        const slot = frame.homes.local(skipped);
        const type = frame.routine.variables[slot].type;
        const empty = frame.add(new Syntax([type.listForm.isEmpty() ? "default" : "[]"], []));
        frame.emit(new NativeDeclare(slot, empty, false));
    }
    const take = is<MoveValue>(node.source.access);
    let rest = false;
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const item = rowAt(node.parts, i);
        const field = item.field;
        const selector: borrow<Use | null> = item.selector;
        const target = item.binding;
        const position = field ?? i;
        const index =
            selector === null ? frame.add(new Syntax([`${position}U`], [])) : writeUse(frame, source, selector);
        if (target !== null) {
            const home = frame.homes.local(target);
            if (item.rest) {
                rest = true;
                collectTail(frame, base, home, position);
            } else {
                const value =
                    field !== null && !owner.block && !owner.view
                        ? frame.add(new FieldAccess(base, owner.keyword, field))
                        : elementOf(frame, base, index, take, false);
                if (count !== null && (owner.block || owner.view)) {
                    const size = frame.add(new Reference(frame.homes.local(count)));
                    const original = source.body.expression(node.source.expression).type;
                    const element = source.program.types.argument(original, 0);
                    const staged = deliverValue(frame, source, element, source.body.binding(target).type, value);
                    const safe = frame.add(
                        new Syntax(["(uint)", " < (uint)", " ? ", " : default"], [index, size, staged]),
                    );
                    frame.emit(new NativeDeclare(home, safe, false));
                } else {
                    frame.emit(new NativeDeclare(home, value, false));
                }
            }
        } else if (skipped !== null) {
            const home = frame.homes.local(skipped);
            const size = count === null ? extentOf(frame, base) : frame.add(new Reference(frame.homes.local(count)));
            const present = frame.add(new Syntax(["(uint)", " < (uint)", ""], [index, size]));
            const block = frame.routine.child();
            frame.routine.enter(block);
            const receiver = frame.add(new Reference(home));
            const value = elementOf(frame, base, index, take, false);
            const call = frame.add(new Syntax(["", ".Add(", ")"], [receiver, value]));
            frame.emit(new NativeEvaluate(call));
            frame.routine.leave();
            frame.emit(new If(present, block, null));
        }
        completeAt(frame, source, item.acquire);
    }
    if (skipped !== null && take && !rest && owner.block) {
        appendTail(frame, base, frame.homes.local(skipped), rowCount(node.parts));
    }
    completeAt(frame, source, node.complete);
}

export function writePatternCheck(frame: mut<Frame>, source: Source, id: StatementRef, node: PatternCheck<Use>): void {
    const length = writeUse(frame, source, node.limit);
    const event = eventAt(source.body, node.check);
    const check: borrow<Fault | BoundCheck | null> = event.check;
    if (is<BoundCheck>(check)) {
        const index = frame.add(new Syntax([`${node.index}U`], []));
        checkBound(frame, source, event, index, length);
    }
    const delivery = node.delivery;
    if (delivery !== null) {
        const staged = frame.homes.local(delivery.staged);
        const binding = frame.homes.local(delivery.binding);
        const type = frame.routine.variables[staged].type;
        const previous = frame.type;
        frame.type = type;
        const origin = frame.add(new Reference(staged));
        const value =
            type.storage() && source.body.binding(delivery.staged).mode.owned()
                ? frame.add(new Syntax(["", ".Take()"], [origin]))
                : origin;
        const stored = source.body.binding(delivery.staged).type;
        const target = source.body.binding(delivery.binding).type;
        const result = deliverValue(frame, source, stored, target, value);
        frame.emit(new NativeDeclare(binding, result, false));
        frame.type = previous;
        completeAt(frame, source, delivery.acquire);
    }
}

export function writeStore(frame: mut<Frame>, source: Source, id: StatementRef, node: Store<Use>): void {
    const target = storePlace(frame, source, node.place, node.previous !== null || node.condition !== null);
    const previous = node.previous;
    if (previous !== null) {
        const slot = frame.homes.local(previous.saved);
        const view = frame.routine.variables[slot].type.keyword === "global::Tsonic.Runtime.UnionLoan";
        const saved = view ? unionRead(frame, source, node.place, target) : target;
        frame.emit(new NativeDeclare(slot, saved, false));
        completeAt(frame, source, previous.old);
    }
    const condition = node.condition;
    const block = frame.routine.child();
    if (condition !== null) {
        completeAt(frame, source, condition.old);
        decisionAt(frame, source, condition.decision);
        if (!source.body.expression(node.value.expression).reachable) {
            return;
        }
        const decision = condition.presence ? frame.add(new Syntax(["", ".Tag != 0"], [target])) : target;
        const test = condition.when ? decision : frame.add(new Syntax(["!(", ")"], [decision]));
        frame.emit(new If(test, block, null));
        frame.routine.enter(block);
    }
    const native = frame.routine.expressionTypes[target];
    const value = native.address
        ? writeStoredLoan(frame, source, node.value)
        : native.keyword === "global::Tsonic.Runtime.UnionLoan"
          ? writeUnionLoan(frame, source, node.value)
          : writeInto(frame, source, node.value, source.body.expression(node.place.expression).type);
    if (eventAt(source.body, node.replace).reachable) {
        replaceValue(frame, source, node, target, value);
    } else {
        finishNever(frame, value);
    }
    if (condition !== null) {
        frame.routine.leave();
        completeAt(frame, source, condition.decision);
    }
}

export function writeUpdate(frame: mut<Frame>, source: Source, id: StatementRef, node: Update<Use>): void {
    const target = storePlace(frame, source, node.place, true);
    const previous = frame.type;
    frame.type = frame.routine.expressionTypes[target];
    const saved = node.saved;
    let left = target;
    if (saved !== null) {
        const home = frame.homes.local(saved);
        frame.emit(new NativeDeclare(home, target, false));
        left = frame.add(new Reference(home));
    }
    const prefix = frame.routine.child();
    frame.routine.enter(prefix);
    completeAt(frame, source, node.old);
    const right = writeUse(frame, source, node.right);
    frame.routine.leave();
    if (frame.routine.blocks[prefix].nodes.len() !== 0) {
        if (saved === null) {
            left = frame.keep(target);
        }
        frame.routine.appendPrefix(prefix);
    }
    if (!eventAt(source.body, node.right.observe).reachable) {
        finishNever(frame, right);
        frame.type = previous;
        return;
    }
    const value = operation(frame, node.operation, left, right);
    const checked = protectedValue(frame, source, eventAt(source.body, node.compute), value, "");
    const result = finishValue(frame, source, node.compute, checked, "");
    replaceValue(frame, source, node, target, result);
    frame.type = previous;
}

export function writeSplit(frame: mut<Frame>, source: Source, id: StatementRef, node: Split<Use>): void {
    const input = writeUse(frame, source, node.source);
    const range = sliceOf(frame, input);
    const view = frame.keep(range);
    const at = writeUse(frame, source, node.at);
    const middle = frame.keep(at);
    const left = frame.homes.local(node.left);
    const right = frame.homes.local(node.right);
    frame.routine.variables[left].type = frame.routine.expressionTypes[range];
    frame.routine.variables[right].type = frame.routine.expressionTypes[range];
    const event = eventAt(source.body, node.begin);
    const length = extentOf(frame, view);
    checkBound(frame, source, event, middle, length);
    completeAt(frame, source, node.begin);
    const before = frame.add(new Syntax(["", ".Window(0U, (uint)", ")"], [view, middle]));
    const after = frame.add(new Syntax(["", ".Window((uint)", ")"], [view, middle]));
    frame.emit(new NativeDeclare(left, before, false));
    frame.emit(new NativeDeclare(right, after, false));
    completeAt(frame, source, node.end);
}

export function writeBranch(frame: mut<Frame>, source: Source, id: StatementRef, node: Branch<Use>): void {
    const other = node.no;
    const reachable = source.body.statement(node.yes).reachable;
    if (!reachable || (other !== null && !source.body.statement(other).reachable)) {
        const condition = writeUse(frame, source, node.test);
        discard(frame, condition);
        if (reachable) {
            writeStatement(frame, source, node.yes);
        } else if (other !== null) {
            writeStatement(frame, source, other);
        }
    } else {
        const condition = writeTest(frame, source, node.test);
        const yes = child(frame, source, node.yes);
        const no = other === null ? null : child(frame, source, other);
        frame.emit(new If(condition, yes, no));
    }
    const join = node.test.decision;
    if (join !== null) {
        completeAt(frame, source, join);
    }
}

export function writeChoose(frame: mut<Frame>, source: Source, id: StatementRef, node: Choose<Use>): void {
    const subjectType = source.body.expression(node.subject.expression).type;
    const native = armType(source.layout.shapes, subjectType);
    if (!labels(native, node)) {
        const subject = writeUse(frame, source, node.subject);
        if (node.subject.save === null) {
            frame.emit(new NativeEvaluate(subject));
        }
        decisions(frame, source, node);
        return;
    }
    const input = writeExpression(frame, source, node.subject.expression, false);
    const subject = observe(frame, source, node.subject, input);
    completeAt(frame, source, node.subject.observe);
    let cases: Case[] = [];
    const miss = node.miss;
    let otherwise = false;
    frame.switches.push(frame.loops.len());
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        let keys: uint32[] = [];
        const values: borrow<List<ConstantId> | null> = arm.constants;
        if (values !== null) {
            frame.emission.labels(source.body, source.cleanup, id, i);
            for (let j: uint32 = 0; j < rowCount(values); j += 1) {
                const value = constantOperand(source.layout.shapes, rowAt(values, j));
                if (value === null) {
                    throw new Error("Unrepresentable switch constant");
                }
                keys.push(frame.add(move(value)));
            }
        }
        const body = switchBody(frame, source, arm.body);
        const fallback = values === null || (miss !== null && miss.position === arm.body.position);
        otherwise = otherwise || fallback;
        cases.push(new Case(move(keys), body, fallback, null));
    }
    if (!otherwise && miss !== null) {
        const body = switchBody(frame, source, miss);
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
    const condition = test === null ? frame.add(new Syntax(["true"], [])) : writeTest(frame, source, test);
    frame.routine.leave();
    const stop = frame.routine.child();
    frame.routine.enter(stop);
    if (test !== null && test.decision !== null && completedAt(source, test.decision)) {
        completeAt(frame, source, test.decision);
    }
    const exhausted = node.exhausted;
    if (exhausted !== null) {
        implicitLeave(frame, source, eventAt(source.body, exhausted));
    }
    frame.routine.leave();
    const body = frame.routine.child();
    frame.loops.push(id.position);
    frame.loopBlocks.push(body);
    frame.routine.enter(body);
    const expanded = frame.routine.blocks[check].nodes.len() !== 0 || frame.routine.blocks[stop].nodes.len() !== 0;
    if (expanded && !node.testAfterBody) {
        testInBody(frame, check, condition, stop);
    }
    const step = node.step;
    const prefix = step !== null || (expanded && node.testAfterBody);
    if (prefix) {
        frame.routine.blocks[body].advanceAt = 0;
    }
    writeStatement(frame, source, node.body);
    if (prefix) {
        const position = frame.routine.blocks[body].nodes.len();
        frame.routine.blocks[body].advanceAt = position;
    }
    if (step !== null) {
        writeStatement(frame, source, step);
    }
    if (expanded && node.testAfterBody) {
        testInBody(frame, check, condition, stop);
    }
    frame.routine.leave();
    frame.loops.pop();
    frame.loopBlocks.pop();
    const actual = expanded ? frame.add(new Syntax(["true"], [])) : condition;
    frame.emit(new While(actual, body, node.testAfterBody));
    completeAt(frame, source, node.onBreak);
}

export function writeTraversal(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    node: Traversal<Use, Suspension, ItemDelivery>,
): void {
    const sourceValue = traversalSource(frame, source, node);
    const item = frame.homes.local(node.item);
    const protocol: borrow<Protocol<Use>> = node.protocol;
    const element = source.body.binding(node.item);
    const storage = frame.routine.expressionTypes[sourceValue];
    const span = storage.view || (storage.block && storage.listForm.isEmpty()) || !storage.inlineStorage.isEmpty();
    const liveSpan = is<Elements>(protocol) && span && source.body.canSuspend;
    const each =
        node.deliver.sourceUnchanged &&
        nativeRequest(source, node) &&
        !liveSpan &&
        !element.storage.addressRequired &&
        !element.storage.escapes &&
        (frame.routine.variables[item].mode.isEmpty() || !retainedLoan(element.storage)) &&
        !element.mode.mutable() &&
        ((is<Elements>(protocol) && protocol.index === null) || is<Producer>(protocol));
    const expression: borrow<Expression> = frame.routine.expressions[sourceValue];
    const collection =
        !each && is<Elements>(protocol) && !is<Reference>(expression) ? frame.keep(sourceValue) : sourceValue;
    const scope = !each && !is<Elements | Scalars | Cursor<Use>>(protocol) ? frame.routine.child() : null;
    if (scope !== null) {
        frame.routine.enter(scope);
    }
    const body = frame.routine.child();
    if (scope !== null) {
        frame.routine.leave();
    }
    frame.loops.push(id.position);
    frame.loopBlocks.push(body);
    if (is<Scalars>(protocol)) {
        const text = frame.keep(collection);
        const offset = frame.temporary(new Type("uint"), "offset");
        const zero = frame.add(new Syntax(["0U"], []));
        frame.emit(new NativeDeclare(offset, zero, false));
        const index = frame.add(new Reference(offset));
        const current = frame.add(new Reference(item));
        const next = frame.add(new Syntax(["", ".TryNextScalar(ref ", ", out var ", ")"], [text, index, current]));
        frame.routine.enter(body);
        completeAt(frame, source, node.deliver.point);
        writeStatement(frame, source, node.body);
        frame.routine.leave();
        frame.emit(new While(next, body, false));
    } else if (each) {
        if (frame.routine.variables[item].type.keyword === "global::Tsonic.Runtime.UnionLoan") {
            frame.routine.variables[item].type = armType(source.layout.shapes, element.type);
        }
        frame.routine.enter(body);
        completeAt(frame, source, node.deliver.point);
        writeStatement(frame, source, node.body);
        frame.routine.leave();
        const iterable = is<Elements>(protocol)
            ? enumerate(frame, collection)
            : is<Producer>(protocol) && node.waiting !== null
              ? frame.add(new AsyncReader(collection))
              : collection;
        frame.emit(new ForEach(item, iterable, body, node.waiting !== null));
    } else if (is<Elements>(protocol)) {
        const supplied = protocol.index;
        const cursor = supplied === null ? frame.temporary(new Type("uint"), "index") : frame.homes.local(supplied);
        const name = frame.routine.variables[cursor].name;
        const zero = frame.add(new Syntax([`uint ${name} = 0`], []));
        const index = frame.add(new Reference(cursor));
        const count = extentOf(frame, collection);
        const condition = frame.add(new Syntax(["", " < ", ""], [index, count]));
        const advance = frame.add(new Syntax(["", "++"], [index]));
        frame.routine.enter(body);
        const value = traversalElement(frame, source, node, collection, index);
        deliver(frame, source, node, value);
        writeStatement(frame, source, node.body);
        frame.routine.leave();
        frame.emit(new For(zero, condition, advance, body));
    } else if (is<Cursor<Use>>(protocol)) {
        writeCursor(frame, source, node, collection, body);
    } else {
        writeProducer(frame, source, node, collection, body);
    }
    decisionAt(frame, source, node.request);
    if (each || is<Elements | Scalars>(protocol)) {
        nativeAt(frame, source, eventAt(source.body, node.request), signalFailed);
        completeAt(frame, source, node.request);
        exhaust(frame, source, node);
        completeAt(frame, source, node.onBreak);
    }
    frame.loops.pop();
    frame.loopBlocks.pop();
}

export function writeProtected(frame: mut<Frame>, source: Source, id: StatementRef, node: Protected): void {
    const handler = node.handler;
    const last = node.finalizer;
    const live = handler !== null && source.body.statement(handler.body).reachable;
    const finish = last !== null && source.body.statement(last).reachable;
    if ((node.leavesFinalizer || node.offers.finalizer) && finish && last !== null) {
        overriding(frame, source, node, last);
    } else if (!live && !finish) {
        writeStatement(frame, source, node.body);
    } else {
        const finalizer = last === null || !finish ? null : nativeFinally(frame, source, last);
        protectedRegion(frame, source, node, finalizer);
        if (last !== null) {
            frame.waiting.remove(last.position);
        }
    }
    completeAt(frame, source, node.after);
}

export function writeReturnValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ReturnValue<Use>): void {
    const value: borrow<Use | null> = node.value;
    let index: uint32 | null = null;
    if (value !== null) {
        if (source.program.types.kind(source.body.expression(value.expression).type).same(kindNever)) {
            const operation = writeUse(frame, source, value);
            finishNever(frame, operation);
            return;
        }
        const output = source.body.signature.result.type;
        const target = is<Task>(source.body.form) ? source.program.types.argument(output, 0) : output;
        const evaluated =
            frame.routine.result.keyword === "global::Tsonic.Runtime.UnionLoan"
                ? writeUnionLoan(frame, source, value)
                : frame.routine.result.address && frame.routine.result.refReturn.isEmpty()
                  ? writeStoredLoan(frame, source, value)
                  : writeInto(frame, source, value, target);
        if (!eventAt(source.body, value.handoff).reachable) {
            finishNever(frame, evaluated);
            return;
        }
        if (frame.routine.expressionTypes[evaluated].keyword === "void") {
            if (
                !source.program.types.kind(target).same(kindVoid) &&
                !is<SequenceBody | AsyncSequence>(source.body.form)
            ) {
                finishNever(frame, evaluated);
                return;
            }
            discard(frame, evaluated);
        } else {
            index = evaluated;
        }
    }
    const mode = source.body.signature.result.mode;
    const byRef = !frame.routine.result.refReturn.isEmpty();
    const access = byRef ? (mode.read() ? "in " : "ref ") : "";
    const exit = leaving(frame, source, node, index, access);
    if (exit.redirected) {
        return;
    }
    const result = exit.value;
    if (is<SequenceBody | AsyncSequence>(source.body.form)) {
        frame.emit(new Yield(null));
    } else {
        frame.emit(new Return(result, byRef));
    }
}

export function writeThrowValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ThrowValue<Use>): void {
    const value = writeUse(frame, source, node.error);
    const result = leaving(frame, source, node, value, "").value;
    if (result === null) {
        throw new Error("Missing error payload");
    }
    const exception = frame.add(new Syntax(["", ".Exception"], [result]));
    let raise = new Raise(exception);
    raise.located = true;
    frame.emit(move(raise));
}

export function writeBreakLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: BreakLoop): void {
    if (leaving(frame, source, node, null, "").redirected) {
        return;
    }
    loopExit(frame, node.loop, true);
}

export function writeContinueLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: ContinueLoop): void {
    if (leaving(frame, source, node, null, "").redirected) {
        return;
    }
    loopExit(frame, node.loop, false);
}

export function writeCloseBody(frame: mut<Frame>, source: Source, id: StatementRef, node: CloseBody): void {
    if (leaving(frame, source, node, null, "").redirected) {
        return;
    }
    frame.emit(new Yield(null));
}

export function writeOffer(frame: mut<Frame>, source: Source, id: StatementRef, node: Offer<Use, Suspension>): void {
    const target = source.program.types.argument(source.body.signature.result.type, 0);
    const value = writeInto(frame, source, node.value, target);
    completeAt(frame, source, node.transfer);
    emitOffer(frame, source, node.waiting, value);
    completeAt(frame, source, node.waiting.point);
    completeAt(frame, source, node.waiting.resume);
}

export function child(frame: mut<Frame>, source: Source, id: StatementRef): uint32 {
    const block = frame.routine.child();
    frame.routine.enter(block);
    writeStatement(frame, source, id);
    frame.routine.leave();
    return block;
}

function labels(type: Type, node: Choose<Use>): boolean {
    if (!type.scalar && type.keyword !== "string") {
        return false;
    }
    if (type.keyword === "float" || type.keyword === "double" || type.wideInteger()) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        if (arm.guard !== null || (rowCount(arm.keys) !== 0 && arm.constants === null)) {
            return false;
        }
    }
    return true;
}

function writeKeys(frame: mut<Frame>, source: Source, arm: Arm<Use>, index: uint32, result: uint32 | null): void {
    const key = rowAt(arm.keys, index);
    const value = writeTest(frame, source, key);
    const more = index + 1 < rowCount(arm.keys);
    if (result !== null) {
        frame.emit(new Assign(result, value, "="));
    } else if (!more) {
        const ignored = frame.add(new Syntax(["_ = ", ""], [value]));
        frame.emit(new NativeEvaluate(ignored));
    }
    if (more) {
        const rest = frame.routine.child();
        frame.routine.enter(rest);
        writeKeys(frame, source, arm, index + 1, result);
        frame.routine.leave();
        const test = result === null ? value : result;
        const no = frame.add(new Syntax(["!(", ")"], [test]));
        frame.emit(new If(no, rest, null));
    }
    const decision = key.decision;
    if (decision !== null && completedAt(source, decision)) {
        completeAt(frame, source, decision);
    }
}

function decisions(frame: mut<Frame>, source: Source, node: Choose<Use>): void {
    const finish = frame.nextLabel;
    const fallback = finish + 1;
    const miss = node.miss;
    frame.nextLabel += 2;
    const search = frame.routine.child();
    let joins: uint32[] = [];
    frame.routine.enter(search);
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        const next = frame.nextLabel;
        frame.nextLabel += 1;
        const guard: borrow<Use | null> = arm.guard;
        for (let j: uint32 = 0; j < 2; j += 1) {
            const joint = arm.decision;
            if (j === 0 && joint === null && i + 1 === rowCount(node.arms) && rowCount(arm.keys) !== 0) {
                writeKeys(frame, source, arm, 0, null);
                continue;
            }
            const point =
                j === 0
                    ? joint !== null || rowCount(arm.keys) === 0
                        ? joint
                        : rowAt(arm.keys, 0).decision
                    : guard === null
                      ? null
                      : guard.decision;
            if (point !== null && completedAt(source, point)) {
                const work = frame.routine.child();
                frame.routine.enter(work);
                completeAt(frame, source, point);
                frame.routine.leave();
                if (frame.routine.blocks[work].nodes.len() !== 0) {
                    frame.routine.leave();
                    const slot = frame.temporary(new Type("bool"), "reached");
                    const initial = frame.add(new Syntax(["false"], []));
                    frame.emit(new NativeDeclare(slot, initial, false));
                    const reached = frame.add(new Reference(slot));
                    const join = frame.routine.child();
                    frame.routine.enter(join);
                    frame.emit(new If(reached, work, null));
                    frame.routine.leave();
                    joins.push(join);
                    frame.routine.enter(search);
                    const active = frame.add(new Syntax(["true"], []));
                    frame.emit(new Assign(reached, active, "="));
                }
            }
            let condition: uint32;
            if (j === 0 && joint !== null) {
                const slot = frame.temporary(new Type("bool"), "matched");
                frame.emit(new NativeDeclare(slot, null, false));
                condition = frame.add(new Reference(slot));
                writeKeys(frame, source, arm, 0, condition);
                decisionAt(frame, source, joint);
            } else if (j === 0 && rowCount(arm.keys) !== 0) {
                condition = writeTest(frame, source, rowAt(arm.keys, 0));
            } else if (j === 1 && guard !== null) {
                condition = writeTest(frame, source, guard);
            } else {
                continue;
            }
            const reject = frame.routine.child();
            frame.routine.enter(reject);
            frame.emit(new Goto(next));
            frame.routine.leave();
            const no = frame.add(new Syntax(["!(", ")"], [condition]));
            frame.emit(new If(no, reject, null));
        }
        if (miss !== null && miss.position === arm.body.position) {
            frame.emit(new Goto(fallback));
        } else {
            const body = child(frame, source, arm.body);
            frame.emit(new BlockStatement(body));
            frame.emit(new Goto(finish));
        }
        if (rowCount(arm.keys) !== 0 || guard !== null) {
            frame.emit(new Label(next));
        }
    }
    if (miss !== null) {
        frame.emit(new Label(fallback));
        writeStatement(frame, source, miss);
    }
    frame.emit(new Label(finish));
    frame.routine.leave();
    frame.routine.appendPrefix(search);
    for (let j = joins.len(); j > 0; j -= 1) {
        frame.routine.appendPrefix(joins[j - 1]);
    }
}

function writeCursor(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    cursor: uint32,
    body: uint32,
): void {
    const guarded = loop.close !== null;
    const scope = frame.routine.child();
    if (guarded) {
        frame.routine.enter(scope);
    }
    frame.routine.enter(body);
    const advance = request(frame, source, loop, cursor);
    const result = frame.keep(advance);
    const empty = frame.add(new Syntax(["", ".Tag == 0U"], [result]));
    const stop = frame.routine.child();
    frame.routine.enter(stop);
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    if (is<Cursor<Use>>(protocol) && protocol.advance.decision !== null) {
        completeAt(frame, source, protocol.advance.decision);
    }
    exhaust(frame, source, loop);
    frame.emit(new Break(""));
    frame.routine.leave();
    frame.emit(new If(empty, stop, null));
    completeAt(frame, source, loop.request);
    const value = cursorItem(frame, source, loop, result);
    deliver(frame, source, loop, value);
    writeStatement(frame, source, loop.body);
    frame.routine.leave();
    const condition = frame.add(new Syntax(["true"], []));
    frame.emit(new While(condition, body, false));
    if (!guarded) {
        completeAt(frame, source, loop.onBreak);
    } else {
        frame.routine.leave();
        const finalizer = frame.routine.child();
        frame.routine.enter(finalizer);
        close(frame, source, loop, cursor);
        frame.routine.leave();
        frame.emit(new Try(scope, null, null, finalizer));
    }
}

export function writeTest(frame: mut<Frame>, source: Source, use: Use): uint32 {
    const observed = writeUse(frame, source, use);
    const decision = use.decision;
    const value =
        decision !== null && samePoint(decision, use.handoff)
            ? observed
            : finishValue(frame, source, use.handoff, observed, "");
    if (decision === null) {
        return value;
    }
    const event = eventAt(source.body, decision);
    if (!event.reachable || !is<Outcomes>(event.outcomes)) {
        return value;
    }
    const outcomes = event.at(0);
    const no = is<Impossible>(outcomes.no);
    const yes = is<Impossible>(outcomes.yes);
    if (no === yes) {
        return value;
    }
    discard(frame, value);
    return frame.add(new Syntax([no ? "true" : "false"], []));
}

function switchBody(frame: mut<Frame>, source: Source, id: StatementRef): uint32 {
    if (source.body.statement(id).reachable) {
        return child(frame, source, id);
    }
    const block = frame.routine.child();
    frame.routine.enter(block);
    const error = frame.add(new Syntax(["new global::System.Diagnostics.UnreachableException()"], []));
    frame.emit(new Raise(error));
    frame.routine.leave();
    return block;
}

function writeProducer(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    collection: uint32,
    body: uint32,
): void {
    const outer = frame.type;
    let producer: uint32;
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    if (is<Producer>(protocol) && loop.waiting !== null) {
        frame.type = new Type(frame.routine.expressionTypes[collection].keyword + ".AsyncReader");
        const reader = frame.add(new AsyncReader(collection));
        producer = frame.keep(reader);
    } else {
        frame.type = frame.routine.expressionTypes[collection];
        producer = is<Reference>(frame.routine.expressions[collection]) ? collection : frame.keep(collection);
    }
    frame.type = outer;
    const scope = frame.routine.blocks[body].parent;
    frame.routine.enter(scope);
    frame.routine.enter(body);
    const more = request(frame, source, loop, producer);
    const stop = frame.routine.child();
    frame.routine.enter(stop);
    exhaust(frame, source, loop);
    frame.emit(new Break(""));
    frame.routine.leave();
    const missing = frame.add(new Syntax(["!(", ")"], [more]));
    frame.emit(new If(missing, stop, null));
    completeAt(frame, source, loop.request);
    if (is<Producer>(protocol) && loop.waiting === null) {
        completeAt(frame, source, loop.deliver.point);
    } else {
        const value = frame.add(new Syntax(["", ".Current"], [producer]));
        deliver(frame, source, loop, value);
    }
    writeStatement(frame, source, loop.body);
    frame.routine.leave();
    const condition = frame.add(new Syntax(["true"], []));
    frame.emit(new While(condition, body, false));
    frame.routine.leave();
    const finalizer = frame.routine.child();
    frame.routine.enter(finalizer);
    close(frame, source, loop, producer);
    frame.routine.leave();
    frame.emit(new Try(scope, null, null, finalizer));
}
