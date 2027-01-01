import { Id } from "@base/identity/id";
import { Written } from "../../layout/scopes.js";
import { type TypeRow } from "@types/rows/type-rows";
import { taken } from "../values/transfer.js";
import { indexRole } from "@program/targets/selection/suggestions";
import { replace } from "lang:storage";
import { Notes } from "../../tree/item.js";
import { comments } from "../comments.js";
import { type Frame, Initializing, mark, discard, finishNever, retainLocal, settle } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { StatementRef, Enter } from "@core/bodies/structure";
import {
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
    type Protocol,
    Elements,
    Producer,
    Scalars,
    Cursor,
} from "@core/bodies/statements";
import {
    type Use,
    type Suspension,
    type ItemDelivery,
    BoundCheck,
    type Outcome,
    Path,
    ReturnResult,
} from "@program/targets/control/events";
import { rowAt, rowCount, type List } from "@platform/list";
import { declareGuards, completeAt, completedAt } from "../cleanup/entries.js";
import { SequenceBody, type Invocation, signalFailed, Task, AsyncSequence } from "@program/targets/control/bodies";
import { Child, Negated, Syntax, Reference, type Expression, AsyncReader, Literal } from "../../tree/expression.js";
import {
    If,
    Try,
    LocalFunction,
    Declare as NativeDeclare,
    Evaluate as NativeEvaluate,
    Case,
    Switch,
    While,
    ForEach,
    For,
    Yield,
    Return,
    Raise,
    Goto,
    Label,
    Break,
    Reader,
} from "../../tree/statement.js";
import { Ordered } from "@program/targets/control/cleanup";
import { intervals, openInterval, suffix, closePhysical } from "../cleanup/ordered.js";
import { eventAt, decisionAt, nativeAt } from "../frame/events.js";
import { writeFallthrough, leaving, loopExit, openReader, closeReader } from "./exits.js";
import { writeUse, writeStoredLoan, writeUnionLoan, writeInto, writeExpression } from "../expressions/expression.js";
import { operation } from "../values/number.js";
import { type ExpressionKind, FunctionValue } from "@core/bodies/expressions";
import { retainedLoan } from "../../layout/loan.js";
import { growing } from "../values/growth.js";
import { bindParts, oldValue, storePlace, replace as replaceValue } from "./stores.js";
import type { Fault } from "@types/domains/operators";
import { checkBound, protectedValue, finishValue } from "../expressions/calls.js";
import { deliverValue, presence, unionRead } from "../values/union.js";
import { writtenOf } from "../types/declared.js";
import { sliceOf, extentOf, enumerate } from "../values/array.js";
import { writeTest, labels, testArm, appendArm } from "./choices.js";
import { armType, itemType } from "../../layout/typing.js";
import { absence } from "../../layout/union.js";
import { addressable, observe } from "../expressions/places.js";
import type { ConstantId } from "@core/storage/constant";
import { constantOperand } from "../values/constant.js";
import {
    implicitLeave,
    testInBody,
    traversalSource,
    forEachSource,
    traversalElement,
    deliver,
    exhaust,
    request,
    cursorItem,
    close,
    headerLocal,
    scalarStep,
} from "./iteration.js";
import { Type } from "../../tree/type.js";
import { kindNever, kindVoid } from "@types/domains/domains";
import { emitOffer } from "../suspension/close.js";
import { distinct } from "../../tree/item.js";

export function writeStatement(frame: mut<Frame>, source: Source, id: StatementRef): void {
    const entry = source.body.statement(id);
    if (!entry.reachable) {
        return;
    }
    const previous = frame.line;
    const site = frame.site;
    const owner = frame.routine.current;
    const start = frame.routine.blocks[owner].nodes.len();
    frame.site = entry.site;
    frame.line = mark(source, entry.site);
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = entry.kind;
    let notes = is<Sequence>(node) ? new Notes() : comments(source.program, entry.site);
    const marked = (start !== 0 && notes.blankBefore) || notes.before.len() !== 0 || notes.after.len() !== 0;
    if (marked) {
        frame.routine.closeRegion();
    }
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
    const end = frame.routine.blocks[owner].nodes.len();
    if (start < end && marked) {
        const first = frame.routine.blocks[owner].nodes[start];
        const last = frame.routine.blocks[owner].nodes[end - 1];
        frame.routine.closeRegion();
        if (first !== last && notes.after.len() !== 0) {
            let tail = new Notes();
            tail.after = replace(notes.after, []);
            frame.routine.statementNotes.set(last, move(tail));
        }
        frame.routine.statementNotes.set(first, move(notes));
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
    const plan = intervals(frame, source, node, region);
    const starts: borrow<(Enter | StatementRef | null)[]> = plan.starts;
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
            } else if (start === null || visit === 0 || rowAt(node.children, visit - 1).position !== start.position) {
                break;
            }
            remaining -= 1;
        }
        if (remaining !== stop) {
            openInterval(frame, plan, remaining, stop);
            const block = frame.routine.child();
            blocks.push(block);
            limits.push(stop);
            frame.protectedScopes.set(node.scope.position, remaining);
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
    if (blocks.len() !== 0 && region !== null) {
        frame.protectedScopes.remove(node.scope.position);
        let depth = blocks.len();
        while (depth !== 0) {
            depth -= 1;
            frame.routine.leave();
            const finalizer = frame.routine.child();
            frame.routine.enter(finalizer);
            if (is<Ordered>(region.form)) {
                suffix(frame, source, region.form, remaining, limits[depth]);
            } else {
                for (let j: uint32 = remaining; j < limits[depth]; j += 1) {
                    closePhysical(frame, source, region, plan.actions[j]);
                }
            }
            frame.routine.leave();
            frame.protect(blocks[depth], finalizer);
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
        frame.received = null;
        if (
            initial !== null &&
            retainedLoan(source.layout.shapes.table.routines.groups, binding.storage) &&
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
                frame.initializing = new Initializing(initial.expression, home);
                value = writeInto(frame, source, initial, binding.type, type);
                frame.initializing = null;
                if (initial.save === null && settle(frame, home, value)) {
                    frame.received = null;
                    completeAt(frame, source, node.complete);
                    return;
                }
            }
        } else if (
            binding.mode.owned() &&
            (frame.routine.variables[home].conditional || source.layout.shapes.selected.facts.hasDuty(binding.type))
        ) {
            value = frame.add(new Syntax(["default"], []));
        }
        if (initial === null || initial.save === null || initial.save.position !== node.binding.position) {
            if (
                initial !== null &&
                value !== null &&
                is<Literal>(frame.routine.expressions[value]) &&
                absence(source.program, binding.type)
            ) {
                frame.homes.singletons.set(home, value);
                completeAt(frame, source, node.complete);
                return;
            }
            let declaration = new NativeDeclare(home, value, false);
            declaration.lendInitial =
                binding.lendInitial &&
                initial !== null &&
                initial.save === null &&
                source.body.expression(initial.expression).type.position === binding.type.position;
            if (initial !== null && value !== null && frame.routine.variables[home].mode === "in ") {
                declaration.materialized = initial.save === null && !addressable(frame, source, initial, value);
            }
            frame.emit(move(declaration));
        }
    }
    completeAt(frame, source, node.complete);
}

export function writeDestructure(frame: mut<Frame>, source: Source, id: StatementRef, node: Destructure<Use>): void {
    const input = writeUse(frame, source, node.source);
    const base =
        node.source.save === null ? frame.hold(input, "", source.body.expression(node.source.expression).names) : input;
    bindParts(frame, source, node, base);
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
            type.storage() && source.body.binding(delivery.staged).mode.owned() ? taken(frame, type, origin) : origin;
        const stored = source.body.binding(delivery.staged).type;
        const target = source.body.binding(delivery.binding).type;
        const result = deliverValue(frame, source, stored, target, value, frame.routine.variables[binding].type);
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
        const saved = view ? unionRead(frame, source, node.place, target) : oldValue(frame, source, node.place, target);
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
        const decision = condition.presence
            ? presence(frame, target, true)
            : oldValue(frame, source, node.place, target);
        const test = condition.when ? decision : frame.add(new Negated(new Child(decision)));
        frame.emit(new If(test, block, null));
        frame.routine.enter(block);
    }
    const native = frame.routine.expressionTypes[target];
    const outer = frame.growing;
    frame.growing = growing(source, id, node);
    const value = native.address
        ? writeStoredLoan(frame, source, node.value)
        : native.keyword === "global::Tsonic.Runtime.UnionLoan"
          ? writeUnionLoan(frame, source, node.value)
          : writeInto(frame, source, node.value, source.body.expression(node.place.expression).type, native);
    frame.growing = outer;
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
    const read = oldValue(frame, source, node.place, target);
    frame.type = frame.routine.expressionTypes[read];
    const saved = node.saved;
    let left = read;
    if (saved !== null) {
        const home = frame.homes.local(saved);
        frame.emit(new NativeDeclare(home, read, false));
        left = frame.add(new Reference(home));
    }
    const prefix = frame.routine.child();
    frame.routine.enter(prefix);
    completeAt(frame, source, node.old);
    const right = writeUse(frame, source, node.right);
    frame.routine.leave();
    if (frame.routine.blocks[prefix].nodes.len() !== 0) {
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
    const view = frame.hold(range, "", source.body.expression(node.source.expression).names);
    const at = writeUse(frame, source, node.at);
    const middle = frame.hold(at, "", source.body.expression(node.at.expression).names);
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
        const decision = node.test.decision;
        if (decision !== null) {
            frame.branchDecisions.push(decision);
        }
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
    const parent = frame.routine.current;
    const before = frame.routine.blocks[parent].nodes.len();
    const counter = headerLocal(frame, source, node);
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
        frame.routine.closeRegion();
    }
    writeStatement(frame, source, node.body);
    completeAt(frame, source, node.onContinue);
    if (prefix) {
        const position = frame.routine.blocks[body].nodes.len();
        frame.routine.blocks[body].advanceAt = position;
        frame.routine.closeRegion();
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
    const at = frame.routine.blocks[body].advanceAt;
    let header = false;
    if (
        counter !== null &&
        at !== null &&
        !expanded &&
        !frame.routine.blocks[body].outerAdvance &&
        frame.routine.blocks[parent].nodes.len() === before + 1 &&
        frame.routine.blocks[body].nodes.len() === at + 1
    ) {
        const first = frame.routine.blocks[parent].nodes[before];
        const last = frame.routine.blocks[body].nodes[at];
        if (!frame.routine.statementNotes.containsKey(first) && !frame.routine.statementNotes.containsKey(last)) {
            frame.routine.blocks[parent].nodes.pop();
            frame.routine.blocks[body].nodes.pop();
            frame.routine.blocks[body].advance = "";
            frame.routine.blocks[body].advanceAt = null;
            frame.emit(new For(first, actual, last, body));
            header = true;
        }
    }
    if (!header) {
        frame.emit(new While(actual, body, node.testAfterBody));
    }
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
    const each = forEachSource(frame, source, node, span);
    const expression: borrow<Expression> = frame.routine.expressions[sourceValue];
    const collection =
        !each && is<Elements>(protocol) && !is<Reference>(expression)
            ? frame.hold(sourceValue, "", source.body.expression(node.source.expression).names)
            : sourceValue;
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
        const next = scalarStep(frame, source, node.source, collection, item);
        frame.routine.enter(body);
        completeAt(frame, source, node.deliver.point);
        writeStatement(frame, source, node.body);
        completeAt(frame, source, node.onContinue);
        frame.routine.leave();
        frame.emit(new While(next, body, false));
    } else if (each) {
        if (frame.routine.variables[item].type.keyword === "global::Tsonic.Runtime.UnionLoan") {
            frame.routine.variables[item].type = armType(source.layout.shapes, element.type);
        } else if (frame.routine.variables[item].type.lentOptional) {
            // The loop lends the element as the list stores it.
            const stored = writtenOf(frame.routine.variables[item].type, element.type);
            frame.routine.variables[item].type = itemType(source.layout.shapes, frame.scopes, stored);
        }
        frame.routine.enter(body);
        completeAt(frame, source, node.deliver.point);
        writeStatement(frame, source, node.body);
        completeAt(frame, source, node.onContinue);
        frame.routine.leave();
        const iterable = is<Elements>(protocol)
            ? enumerate(frame, collection)
            : is<Producer>(protocol) && node.waiting !== null
              ? frame.add(new AsyncReader(collection))
              : collection;
        let loop = new ForEach(item, iterable, body, node.waiting !== null);
        loop.byRef = is<Elements>(protocol) && span && frame.routine.variables[item].mode === "in ";
        frame.emit(move(loop));
    } else if (is<Elements>(protocol)) {
        const supplied = protocol.index;
        const cursor =
            supplied === null ? frame.temporary(new Type("uint"), indexRole.names(null)) : frame.homes.local(supplied);
        const outer = frame.type;
        frame.type = frame.routine.variables[cursor].type;
        const zero = frame.add(new Syntax(["0"], []));
        const index = frame.add(new Reference(cursor));
        frame.type = outer;
        const count = extentOf(frame, collection);
        const condition = frame.add(new Syntax(["", " < ", ""], [index, count]));
        const advance = frame.add(new Syntax(["", "++"], [index]));
        frame.routine.enter(body);
        const value = traversalElement(frame, source, node, collection, index);
        deliver(frame, source, node, value);
        writeStatement(frame, source, node.body);
        completeAt(frame, source, node.onContinue);
        frame.routine.leave();
        const begin = frame.routine.record(new NativeDeclare(cursor, zero, false), frame.line);
        const next = frame.routine.record(new NativeEvaluate(advance), frame.line);
        frame.emit(new For(begin, condition, next, body));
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
    if (!live && !finish) {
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
    const byRef = !frame.routine.result.refReturn.isEmpty();
    let branched = false;
    let displaced = false;
    let index: uint32 | null = null;
    const output = source.body.signature.result.type;
    const target = is<Task>(source.body.form) ? source.program.types.argument(output, 0) : output;
    if (value !== null) {
        if (source.program.types.kind(source.body.expression(value.expression).type).same(kindNever)) {
            const operation = writeUse(frame, source, value);
            finishNever(frame, operation);
            return;
        }
        // Only a surviving return participates in result inference. A different
        // operand can still own a value and must execute before the finalizer.
        const exit = eventAt(source.body, node.leave);
        displaced =
            source.body.expression(value.expression).type.position !== target.position &&
            exit.reachable &&
            exit.at(0).delivered === null;
        const direct = !displaced && byRef && value.save === null;
        frame.returnPlace = direct ? value.expression.position : null;
        let evaluated: uint32;
        if (displaced) {
            const outcome: borrow<Outcome | null> = exit.at(0).left;
            if (is<Path>(outcome)) {
                const pending = outcome.transfer.pending;
                const saved = pending.payload;
                evaluated =
                    saved !== null && is<ReturnResult>(pending.reason) && pending.mode.owned()
                        ? writeInto(
                              frame,
                              source,
                              value,
                              source.body.binding(saved).type,
                              frame.routine.variables[frame.homes.local(saved)].type,
                          )
                        : writeUse(frame, source, value);
            } else {
                evaluated = writeUse(frame, source, value);
            }
        } else if (frame.routine.result.keyword === "global::Tsonic.Runtime.UnionLoan") {
            evaluated = writeUnionLoan(frame, source, value);
        } else if (frame.routine.result.address && frame.routine.result.refReturn.isEmpty()) {
            evaluated = writeStoredLoan(frame, source, value);
        } else {
            evaluated = writeInto(
                frame,
                source,
                value,
                target,
                is<Task>(source.body.form) ? frame.routine.outcome : frame.routine.result,
            );
        }
        branched = direct && frame.returnPlace === null;
        frame.returnPlace = null;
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
    const access = byRef && !displaced ? (mode.read() ? "in " : "ref ") : "";
    const result = leaving(frame, source, node, index, access);
    if (branched) {
        if (result === null || index === null || result !== index) {
            throw new Error("A conditional reference return requires a shared exit");
        }
        return;
    }
    if (is<SequenceBody | AsyncSequence>(source.body.form)) {
        frame.emit(new Yield(null));
    } else if (displaced) {
        if (result !== null) {
            discard(frame, result);
        }
        if (source.program.types.kind(target).same(kindVoid) || source.program.types.kind(target).same(kindNever)) {
            frame.emit(new Return(null, false));
        } else {
            // Leave the try without raising a spurious error in its own handler.
            let label = frame.displacedExit;
            if (label === null) {
                label = frame.nextLabel;
                frame.nextLabel += 1;
                frame.displacedExit = label;
            }
            frame.emit(new Goto(label));
        }
    } else {
        frame.emit(new Return(result, byRef));
    }
}

export function writeThrowValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ThrowValue<Use>): void {
    const value = writeUse(frame, source, node.error);
    const result = leaving(frame, source, node, value, "");
    if (result === null) {
        throw new Error("Missing error payload");
    }
    const exception = frame.add(new Syntax(["", ".Exception"], [result]));
    let raise = new Raise(exception);
    raise.located = true;
    frame.emit(move(raise));
}

export function writeBreakLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: BreakLoop): void {
    leaving(frame, source, node, null, "");
    loopExit(frame, source, node.loop, true);
}

export function writeContinueLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: ContinueLoop): void {
    leaving(frame, source, node, null, "");
    loopExit(frame, source, node.loop, false);
}

export function writeCloseBody(frame: mut<Frame>, source: Source, id: StatementRef, node: CloseBody): void {
    leaving(frame, source, node, null, "");
    frame.emit(new Yield(null));
}

export function writeOffer(frame: mut<Frame>, source: Source, id: StatementRef, node: Offer<Use, Suspension>): void {
    const target = source.program.types.argument(source.body.signature.result.type, 0);
    const declared = frame.routine.result.declared;
    const open = declared === null ? null : source.program.types.argument(new Id<TypeRow>(declared), 0);
    const wanted = itemType(source.layout.shapes, frame.scopes, new Written(open, target, 0));
    const value = writeInto(frame, source, node.value, target, wanted);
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

function decisions(frame: mut<Frame>, source: Source, node: Choose<Use>): void {
    const finish = frame.nextLabel;
    const fallback = finish + 1;
    let fallthrough = false;
    let fallbackUsed = false;
    const miss = node.miss;
    frame.nextLabel += 2;
    const search = frame.routine.child();
    let joins: uint32[] = [];
    frame.routine.enter(search);
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        const next = testArm(frame, source, arm, i + 1 === rowCount(node.arms), joins);
        if (miss !== null && miss.position === arm.body.position) {
            fallbackUsed = true;
            frame.emit(new Goto(fallback));
        } else {
            const body = child(frame, source, arm.body);
            if (appendArm(frame, body) && (miss !== null || i + 1 !== rowCount(node.arms))) {
                fallthrough = true;
                frame.emit(new Goto(finish));
            }
        }
        if (next !== null) {
            frame.emit(new Label(next));
        }
    }
    if (miss !== null) {
        if (fallbackUsed) {
            frame.emit(new Label(fallback));
        }
        writeStatement(frame, source, miss);
    }
    if (fallthrough) {
        frame.emit(new Label(finish));
    }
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
    const empty = presence(frame, result, false);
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
    completeAt(frame, source, loop.onContinue);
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
        frame.protect(scope, finalizer);
    }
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
    const missing = frame.add(new Negated(new Child(more)));
    frame.emit(new If(missing, stop, null));
    completeAt(frame, source, loop.request);
    if (is<Producer>(protocol) && loop.waiting === null) {
        completeAt(frame, source, loop.deliver.point);
    } else {
        const value = frame.add(new Syntax(["", ".Current"], [producer]));
        deliver(frame, source, loop, value);
    }
    writeStatement(frame, source, loop.body);
    completeAt(frame, source, loop.onContinue);
    frame.routine.leave();
    const condition = frame.add(new Syntax(["true"], []));
    frame.emit(new While(condition, body, false));
    frame.routine.leave();
    const finalizer = frame.routine.child();
    frame.routine.enter(finalizer);
    close(frame, source, loop, producer);
    frame.routine.leave();
    frame.protect(scope, finalizer);
}

export function nativeFinally(frame: mut<Frame>, source: Source, last: StatementRef): uint32 {
    frame.finalizers.push(last.position);
    const block = child(frame, source, last);
    frame.finalizers.pop();
    const selector: uint32 | null = frame.waiting.get(last.position);
    if (selector !== null) {
        const initial = frame.add(new Syntax(["0U"], []));
        frame.emit(new NativeDeclare(selector, initial, false));
    }
    return block;
}

export function protectedRegion(frame: mut<Frame>, source: Source, node: Protected, finalizer: uint32 | null): void {
    const handler = node.handler;
    const live = handler !== null && source.body.statement(handler.body).reachable;
    if (live && node.offers.body) {
        openReader(frame);
    }
    const body = child(frame, source, node.body);
    let reader: Reader | null = null;
    if (live && node.offers.body) {
        reader = closeReader(frame, source);
    }
    const error = handler === null || !live ? null : handler.error;
    const fault = error === null ? null : frame.homes.local(error);
    const caught = handler === null || !live ? null : child(frame, source, handler.body);
    let guard = new Try(body, fault, caught, finalizer);
    if (live && (node.offers.body || node.offers.handler)) {
        guard.delayed = distinct("failure", frame.routine.taken);
        guard.reader = move(reader);
    }
    frame.emit(move(guard));
}
