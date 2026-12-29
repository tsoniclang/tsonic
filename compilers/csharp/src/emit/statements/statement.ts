import { kindVoid } from "@types/domains/domains";
import { emitOffer } from "../suspension/close.js";
import { declareGuards, completeAt, enterCleanup } from "../cleanup/entries.js";
import { type Expression, Invoke, Await, TextCall, MachineUnit, CollectionCall } from "../../tree/expression.js";
import { Cursor } from "@core/bodies/statements";
import { kindNever } from "@types/domains/domains";
import { CopyValue, Impossible, Outcomes } from "@program/targets/control/events";
import { armTag } from "../../layout/union.js";
import { armType } from "../../layout/shape.js";
import { FunctionValue, type ExpressionKind } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import { LocalFunction } from "../../tree/statement.js";
import { Enter } from "@core/bodies/structure";
import { writeExpression } from "../expressions/expression.js";
import { finishValue, observe } from "../expressions/places.js";
import { sliceOf, enumerate, extentOf, elementOf } from "../values/array.js";
import { MoveValue } from "@program/targets/control/events";
import type { ConstantId } from "@core/storage/constant";
import { constantOperand } from "../values/constant.js";
import { Label, Goto } from "../../tree/statement.js";
import type { Protocol, StatementKind } from "@core/bodies/statements";
import type { Outcome } from "@program/targets/control/events";
import type { Fault } from "@types/domains/operators";
import type { List } from "@platform/list";
import { rowAt, rowCount } from "@platform/list";
import { BoundCheck, Path } from "@program/targets/control/events";
import { Ordered } from "@program/targets/control/cleanup";
import { unionRead, deliverValue } from "../values/union.js";
import { Task, SequenceBody, AsyncSequence } from "@program/targets/control/bodies";
import { Elements, Scalars, Producer } from "@core/bodies/statements";
import { eventAt, outcomesAt } from "../frame/events.js";
import { mark } from "../frame/frame.js";
import { writeUse, writeInto, writeStoredLoan, finishNever } from "../expressions/expression.js";
import { checkBound } from "../expressions/places.js";
import { storePlace, replace as replaceValue } from "./stores.js";
import { request, exhaust, close, deliver, retainLocal, traversalElement } from "./iteration.js";
import { operation } from "../values/number.js";
import { protectedStarts, suffix } from "../cleanup/ordered.js";
import { depart, leaving } from "./exits.js";
import { distinct } from "../../tree/item.js";
import { Type } from "../../tree/type.js";
import { FieldAccess, Reference, Syntax, AsyncReader } from "../../tree/expression.js";
import {
    Assign,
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
    Continue,
    Yield,
} from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { StatementRef } from "@core/bodies/structure";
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
    if (unopened !== null && id.position === source.body.root.position) {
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
        if (!exit.resumesWaiting) {
            const choices = outcomesAt(exit, frame.context);
            const result: borrow<Outcome | null> = choices.completed;
            const implicit: borrow<Outcome | null> = choices.left;
            if (is<Path>(result)) {
                depart(frame, source, result.transfer);
            } else if (is<Path>(implicit)) {
                enterCleanup(frame, source, implicit.transfer, null);
                if (id.position === source.body.root.position) {
                    if (is<Task>(source.body.form)) {
                        frame.emit(new Return(null, false));
                    } else if (is<SequenceBody | AsyncSequence>(source.body.form)) {
                        frame.emit(new Yield(null));
                    }
                }
            }
        }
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
    if (
        source.program.types.kind(source.body.expression(node.value.expression).type).same(kindNever) ||
        !eventAt(source.body, node.value.handoff).reachable
    ) {
        finishNever(frame, result);
        return;
    }
    discard(frame, result);
}

export function discard(frame: mut<Frame>, value: uint32): void {
    const previous = frame.performed;
    if (previous !== null && previous === value) {
        frame.performed = null;
        return;
    }
    const type = frame.routine.expressionTypes[value];
    const item: borrow<Expression> = frame.routine.expressions[value];
    if (type.keyword === "void" || is<Invoke | Await | TextCall | MachineUnit | CollectionCall>(item)) {
        frame.emit(new NativeEvaluate(value));
    } else {
        const ignored = frame.add(new Syntax(["_ = ", ""], [value]));
        frame.emit(new NativeEvaluate(ignored));
    }
}

export function writeDeclare(frame: mut<Frame>, source: Source, id: StatementRef, node: Declare<Use>): void {
    const initial: borrow<Use | null> = node.initial;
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
        completeAt(frame, source, initial.observe);
        frame.emit(move(declaration));
    } else {
        const type = frame.routine.variables[home].type;
        const binding = source.body.binding(node.binding);
        if (
            initial !== null &&
            binding.storage.suspended &&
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
                const observed = writeUse(frame, source, initial);
                value = unionRead(frame, source, initial, observed);
            } else {
                value = writeInto(frame, source, initial, source.body.binding(node.binding).type);
            }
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
        frame.emit(new NativeDeclare(slot, target, false));
        completeAt(frame, source, previous.old);
    }
    const condition = node.condition;
    const block = frame.routine.child();
    if (condition !== null) {
        completeAt(frame, source, condition.old);
        const decision = condition.presence ? frame.add(new Syntax(["", ".Tag != 0"], [target])) : target;
        const test = condition.when ? decision : frame.add(new Syntax(["!(", ")"], [decision]));
        frame.emit(new If(test, block, null));
        frame.routine.enter(block);
    }
    const value = frame.routine.expressionTypes[target].address
        ? writeStoredLoan(frame, source, node.value)
        : writeInto(frame, source, node.value, source.body.expression(node.place.expression).type);
    replaceValue(frame, source, node, target, value);
    if (condition !== null) {
        frame.routine.leave();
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
    const value = operation(frame, node.operation, left, right);
    completeAt(frame, source, node.compute);
    replaceValue(frame, source, node, target, value);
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
    if (!source.body.statement(node.yes).reachable) {
        const value = writeUse(frame, source, node.test);
        const test = finishValue(frame, source, node.test.handoff, value, "");
        discard(frame, test);
        if (other !== null) {
            writeStatement(frame, source, other);
        }
        return;
    }
    if (other !== null && !source.body.statement(other).reachable) {
        const value = writeUse(frame, source, node.test);
        const test = finishValue(frame, source, node.test.handoff, value, "");
        discard(frame, test);
        writeStatement(frame, source, node.yes);
        return;
    }
    const condition = writeTest(frame, source, node.test);
    const yes = child(frame, source, node.yes);
    const no = other === null ? null : child(frame, source, other);
    frame.emit(new If(condition, yes, no));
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
    let otherwise = false;
    frame.switches.push(frame.loops.len());
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        let keys: uint32[] = [];
        const values: borrow<List<ConstantId> | null> = arm.constants;
        if (values !== null) {
            for (let j: uint32 = 0; j < rowCount(values); j += 1) {
                const value = constantOperand(source.layout.shapes, rowAt(values, j));
                if (value === null) {
                    throw new Error("Unrepresentable switch constant");
                }
                keys.push(frame.add(move(value)));
            }
        }
        const body = switchBody(frame, source, arm.body);
        if (values === null) {
            otherwise = true;
        }
        cases.push(new Case(move(keys), body, values === null, null));
    }
    const miss = node.miss;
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
    const body = frame.routine.child();
    frame.loops.push(id.position);
    frame.loopBlocks.push(body);
    frame.routine.enter(body);
    const expanded = frame.routine.blocks[check].nodes.len() !== 0;
    if (expanded && !node.testAfterBody) {
        testInBody(frame, check, condition);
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
        testInBody(frame, check, condition);
    }
    frame.routine.leave();
    frame.loops.pop();
    frame.loopBlocks.pop();
    const actual = expanded ? frame.add(new Syntax(["true"], [])) : condition;
    frame.emit(new While(actual, body, node.testAfterBody));
}

export function writeTraversal(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    node: Traversal<Use, Suspension, ItemDelivery>,
): void {
    const sourceValue = writeUse(frame, source, node.source);
    const item = frame.homes.local(node.item);
    const protocol: borrow<Protocol<Use>> = node.protocol;
    const unchanged = node.deliver.sourceUnchanged;
    const element = source.body.binding(node.item);
    const storage = frame.routine.expressionTypes[sourceValue];
    const span = storage.view || (storage.block && storage.listForm.isEmpty()) || !storage.inlineStorage.isEmpty();
    const liveSpan = is<Elements>(protocol) && span && source.body.canSuspend;
    const each =
        unchanged &&
        !liveSpan &&
        !element.storage.addressRequired &&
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
        const outer = frame.type;
        let producer: uint32;
        if (is<Producer>(protocol) && node.waiting !== null) {
            frame.type = new Type(storage.keyword + ".AsyncReader");
            const reader = frame.add(new AsyncReader(collection));
            producer = frame.keep(reader);
            frame.type = outer;
        } else {
            producer = frame.keep(collection);
        }
        if (scope === null) {
            throw new Error("Missing selected producer scope");
        }
        frame.routine.enter(scope);
        const more = request(frame, source, node, producer);
        frame.routine.enter(body);
        if (is<Producer>(protocol) && node.waiting === null) {
            completeAt(frame, source, node.deliver.point);
        } else {
            const value = frame.add(new Syntax(["", ".Current"], [producer]));
            deliver(frame, source, node, value);
        }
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
    const handler = node.handler;
    const last = node.finalizer;
    const live = handler !== null && source.body.statement(handler.body).reachable;
    const finish = last !== null && source.body.statement(last).reachable;
    if (!live && !finish) {
        writeStatement(frame, source, node.body);
    } else {
        const body = child(frame, source, node.body);
        const error = handler === null || !live ? null : handler.error;
        const fault = error === null ? null : frame.homes.local(error);
        const caught = handler === null || !live ? null : child(frame, source, handler.body);
        const finalizer = last === null || !finish ? null : child(frame, source, last);
        frame.emit(new Try(body, fault, caught, finalizer));
    }
    const after = eventAt(source.body, node.after);
    if (after.reachable && !after.resumesWaiting) {
        const outcome: borrow<Outcome | null> = outcomesAt(after, frame.context).completed;
        if (is<Path>(outcome)) {
            depart(frame, source, outcome.transfer);
        }
    }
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
        let evaluated: uint32;
        if (frame.routine.result.keyword === "global::Tsonic.Runtime.UnionLoan") {
            const observed = writeUse(frame, source, value);
            evaluated = unionRead(frame, source, value, observed);
        } else {
            evaluated = writeInto(frame, source, value, target);
        }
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
    const result = leaving(frame, source, id, index, access);
    if (is<SequenceBody | AsyncSequence>(source.body.form)) {
        frame.emit(new Yield(null));
    } else {
        frame.emit(new Return(result, byRef));
    }
}

export function writeThrowValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ThrowValue<Use>): void {
    const value = writeUse(frame, source, node.error);
    const result = leaving(frame, source, id, value, "");
    if (result === null) {
        throw new Error("Missing error payload");
    }
    const exception = frame.add(new Syntax(["", ".Exception"], [result]));
    let raise = new Raise(exception);
    raise.located = true;
    frame.emit(move(raise));
}

export function writeBreakLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: BreakLoop): void {
    leaving(frame, source, id, null, "");
    const exit = loopExit(frame, node.loop, true);
    frame.emit(move(exit));
}

export function writeContinueLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: ContinueLoop): void {
    leaving(frame, source, id, null, "");
    const exit = loopExit(frame, node.loop, false);
    frame.emit(move(exit));
}

export function writeCloseBody(frame: mut<Frame>, source: Source, id: StatementRef, node: CloseBody): void {
    leaving(frame, source, id, null, "");
    frame.emit(new Yield(null));
}

export function writeOffer(frame: mut<Frame>, source: Source, id: StatementRef, node: Offer<Use, Suspension>): void {
    const target = source.program.types.argument(source.body.signature.result.type, 0);
    const value = node.delegated ? writeUse(frame, source, node.value) : writeInto(frame, source, node.value, target);
    completeAt(frame, source, node.transfer);
    if (node.delegated) {
        const item = frame.temporary(armType(source.layout.shapes, target), "item");
        const body = frame.routine.child();
        frame.routine.enter(body);
        const outer = frame.type;
        frame.type = frame.routine.variables[item].type;
        const element = frame.add(new Reference(item));
        frame.type = outer;
        emitOffer(frame, source, node.waiting, element);
        frame.routine.leave();
        frame.emit(new ForEach(item, value, body, is<AsyncSequence>(source.body.form)));
    } else {
        emitOffer(frame, source, node.waiting, value);
    }
    completeAt(frame, source, node.waiting.resume);
}

export function child(frame: mut<Frame>, source: Source, id: StatementRef): uint32 {
    const block = frame.routine.child();
    frame.routine.enter(block);
    writeStatement(frame, source, id);
    frame.routine.leave();
    return block;
}

function loopExit(frame: mut<Frame>, loop: StatementRef, breaking: boolean): Break | Continue {
    let i = frame.loops.len();
    while (i !== 0) {
        i -= 1;
        if (frame.loops[i] !== loop.position) {
            continue;
        }
        const count = frame.switches.len();
        const intercepted = breaking && count !== 0 && frame.switches[count - 1] > i;
        const block = frame.loopBlocks[i];
        const explicitStep = !breaking && frame.routine.blocks[block].advanceAt !== null;
        if (explicitStep) {
            if (frame.routine.blocks[block].advance.isEmpty()) {
                const name = distinct("nextIteration", frame.routine.taken);
                frame.routine.blocks[block].advance = name;
            }
            return new Continue(frame.routine.blocks[block].advance, true);
        }
        let label = "";
        if (intercepted || i + 1 !== frame.loops.len()) {
            if (frame.routine.blocks[block].label.isEmpty()) {
                const name = distinct("outer", frame.routine.taken);
                frame.routine.blocks[block].label = name;
            }
            label = frame.routine.blocks[block].label;
        }
        return breaking ? new Break(label) : new Continue(label, false);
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

function decisions(frame: mut<Frame>, source: Source, node: Choose<Use>): void {
    const finish = frame.nextLabel;
    frame.nextLabel += 1;
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        const hit = frame.nextLabel;
        const next = hit + 1;
        frame.nextLabel += 2;
        const count = rowCount(arm.keys);
        if (count !== 0) {
            for (let j: uint32 = 0; j < count; j += 1) {
                const condition = writeUse(frame, source, rowAt(arm.keys, j));
                const block = frame.routine.child();
                frame.routine.enter(block);
                frame.emit(new Goto(hit));
                frame.routine.leave();
                frame.emit(new If(condition, block, null));
            }
            frame.emit(new Goto(next));
            frame.emit(new Label(hit));
        }
        const guard: borrow<Use | null> = arm.guard;
        if (guard !== null) {
            const test = writeUse(frame, source, guard);
            const reject = frame.routine.child();
            frame.routine.enter(reject);
            frame.emit(new Goto(next));
            frame.routine.leave();
            const no = frame.add(new Syntax(["!(", ")"], [test]));
            frame.emit(new If(no, reject, null));
        }
        const body = child(frame, source, arm.body);
        frame.emit(new BlockStatement(body));
        frame.emit(new Goto(finish));
        if (count !== 0 || guard !== null) {
            frame.emit(new Label(next));
        }
    }
    const miss = node.miss;
    if (miss !== null) {
        writeStatement(frame, source, miss);
    }
    frame.emit(new Label(finish));
}

function appendTail(frame: mut<Frame>, base: uint32, home: uint32, first: uint32): void {
    const receiver = frame.add(new Reference(home));
    const cursor = frame.temporary(new Type("uint"), "index");
    const name = frame.routine.variables[cursor].name;
    const start = frame.add(new Syntax([`uint ${name} = ${first}U`], []));
    const index = frame.add(new Reference(cursor));
    const length = extentOf(frame, base);
    const test = frame.add(new Syntax(["", " < ", ""], [index, length]));
    const step = frame.add(new Syntax(["", "++"], [index]));
    const block = frame.routine.child();
    frame.routine.enter(block);
    const value = elementOf(frame, base, index, true, true);
    const append = frame.add(new Syntax(["", ".Add(", ")"], [receiver, value]));
    frame.emit(new NativeEvaluate(append));
    frame.routine.leave();
    frame.emit(new For(start, test, step, block));
}

function collectTail(frame: mut<Frame>, base: uint32, home: uint32, first: uint32): void {
    const type = frame.routine.variables[home].type;
    const from = frame.routine.expressionTypes[base];
    if (!from.inlineStorage.isEmpty() && type.listForm.isEmpty()) {
        const empty = frame.add(new Syntax(["default"], []));
        frame.emit(new NativeDeclare(home, empty, false));
        appendTail(frame, base, home, first);
        return;
    }
    if (type.listForm.isEmpty() && from.block && from.listForm.isEmpty()) {
        const empty = frame.add(new Syntax(["default"], []));
        frame.emit(new NativeDeclare(home, empty, false));
        const receiver = frame.add(new Reference(home));
        const action = frame.add(new Syntax(["", ".Range(ref ", `, ${first}U, uint.MaxValue)`], [receiver, base]));
        frame.emit(new NativeEvaluate(action));
        return;
    }
    const span =
        from.listForm === "list"
            ? frame.add(new Syntax(["global::System.Runtime.InteropServices.CollectionsMarshal.AsSpan(", ")"], [base]))
            : enumerate(frame, base);
    const before = type.listForm.isEmpty() ? type.keyword + ".Adopt(" : "[.. ";
    const after = type.listForm.isEmpty() ? ".ToArray())" : "]";
    const result = frame.add(new Syntax([before, `[${first}..]${after}`], [span]));
    frame.emit(new NativeDeclare(home, result, false));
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
    exhaust(frame, source, loop);
    frame.emit(new Break(""));
    frame.routine.leave();
    frame.emit(new If(empty, stop, null));
    const item = source.body.binding(loop.item);
    const tag = armTag(source.program, item.type);
    const type = frame.routine.variables[frame.homes.local(loop.item)].type;
    const access = loop.deliver.access;
    let suffix = "";
    if (type.storage()) {
        if (is<MoveValue>(access)) {
            suffix = ".Take()";
        } else if (is<CopyValue>(access) && type.copyMethod()) {
            suffix = ".Copy()";
        }
    }
    const value = frame.add(new Syntax(["", `.Data.a${tag}${suffix}`], [result]));
    deliver(frame, source, loop, value);
    writeStatement(frame, source, loop.body);
    frame.routine.leave();
    const condition = frame.add(new Syntax(["true"], []));
    frame.emit(new While(condition, body, false));
    if (guarded) {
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
    const value = finishValue(frame, source, use.handoff, observed, "");
    const decision = use.decision;
    if (decision === null) {
        return value;
    }
    const event = eventAt(source.body, decision);
    if (!event.reachable || !is<Outcomes>(event.outcomes)) {
        return value;
    }
    const outcomes = outcomesAt(event, frame.context);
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
