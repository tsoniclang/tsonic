import { protectedOperation } from "../expressions/result.js";
import { runtimeDropBytes, runtimeGaps, runtimeLeaveOut, runtimeMakeBytes } from "../../runtime/catalog.js";
import { intrinsicArray } from "../../tree/intrinsic.js";
import {
    signalCompleted as completed,
    signalLeft as left,
    signalFailed as failed,
} from "@program/targets/control/bodies";
import {
    nativeStep,
    fallthrough,
    canFail,
    checkResults,
    payload as exitPayload,
    explicitWork,
} from "../cleanup/groups.js";
import { writeSignal, complete, resumeWaiting, protectedWork, quiet } from "../cleanup/entries.js";
import { activate } from "../cleanup/ends.js";
import { AsyncSequence, Task } from "@program/targets/control/bodies";
import { copied } from "../values/copy.js";
import { closeEnds, openEnd } from "../cleanup/ordered.js";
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
    Cursor,
    Elements,
    Scalars,
} from "@core/bodies/statements";
import { type BindingRef, StatementRef, Convert, Install, Leave, Observe } from "@core/bodies/structure";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { type Event, type ItemDelivery, type Suspension, type Use } from "@program/targets/control/events";
import { type Frame, FaultSite } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { type List, rowAt, rowCount } from "@platform/list";
import type { ConstantId } from "@core/storage/constant";
import { constantValue } from "../values/constant.js";
import { ArrayShape, ListShape, type Shape, SliceShape } from "../../layout/model/shape.js";
import { cell } from "../../layout/loans/forms.js";
import { Binding, Label } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Assign, Choice, Element, type Expression, YieldValue } from "../../tree/expression.js";
import { TruthLiteral } from "../../tree/literal.js";
import { operatorLess, operatorNot, operatorEqual, operatorAdd } from "../../tree/operator.js";
import {
    DoWhile,
    ArrayPattern,
    Break,
    Case,
    Caught,
    Constant,
    Finalized,
    Group,
    If,
    Protect,
    Raise,
    Repeat,
    Return,
    Switch,
    Variable,
    ForOf,
} from "../../tree/statement.js";
import {
    bounds,
    decision,
    knownDecision,
    transferUse,
    writeAs,
    writeUse,
    writeValue,
} from "../expressions/expression.js";
import { selectPlace } from "../expressions/places.js";
import { binding } from "../frame/bindings.js";
import { declare, storeSlot } from "../frame/declarations.js";
import { eventAt } from "../frame/events.js";
import {
    binary,
    type ExpressionId,
    integer,
    invokeMember,
    list,
    member,
    nothing,
    reference,
    unary,
} from "../frame/expression.js";
import { beginClose, bypassClosed, closePaused, preserveClose } from "../suspension/close.js";
import { resume, suspend } from "../suspension/resume.js";
import { arithmetic } from "../values/number.js";
import { Address, Stored } from "../frame/address.js";
import { content, fieldRow } from "../values/place.js";
import { countOf, Whole } from "../values/slice.js";
import { present } from "../values/union.js";
import { jump, usedLabel } from "./exits.js";
import { replace } from "./stores.js";
import {
    type Walk,
    nativeElements,
    nativeRequest,
    controlledRequest,
    exhaustionWork,
    advance,
    deliver,
    exhaust,
    close,
} from "./iteration.js";

export function writeStatement(frame: mut<Frame>, source: Source, id: StatementRef): void {
    const row = source.body.statement(id);
    if (!row.reachable) {
        return;
    }
    frame.enterLevel(row.site);
    frame.link.from(source.program, row.site);
    if (frame.depth <= 384) {
        selected(frame, source, id);
        fallthrough(frame, source, row.events);
    }
    frame.leaveLevel();
}

export function writeSequence(frame: mut<Frame>, source: Source, id: StatementRef, node: Sequence): void {
    activate(frame, source, node);
    openEnd(frame, source, node.scope, null);
    const active = frame.active;
    if (active === null || active.position !== id.position) {
        complete(frame, source, node.enter);
    }
    for (let i: uint32 = 0; i < rowCount(node.children); i += 1) {
        const child = rowAt(node.children, i);
        writeStatement(frame, source, child);
        if (i + 1 < rowCount(node.children) && source.body.statement(rowAt(node.children, i + 1)).reachable) {
            const statement = source.body.statement(child);
            if (statement.reachable && is<Declare<Use>>(statement.kind)) {
                openEnd(frame, source, node.scope, statement.kind.complete);
            }
        }
    }
    const end = eventAt(source.body, node.fallthrough);
    if (end.reachable) {
        writeSignal(frame, source, end, completed, null);
        writeSignal(frame, source, end, left, null);
        const active = frame.active;
        if (active !== null && active.position === id.position) {
            resumeWaiting(frame, source);
        }
    }
    closeEnds(frame, source, node.scope);
}

export function writeEvaluate(frame: mut<Frame>, source: Source, id: StatementRef, node: Evaluate<Use>): void {
    const value = writeValue(frame, source, node.value);
    frame.effect(value);
}

export function writeDeclare(frame: mut<Frame>, source: Source, id: StatementRef, node: Declare<Use>): void {
    const initial: borrow<Use | null> = node.initial;
    if (initial === null) {
        declare(frame, source, node.binding, null);
    } else {
        const observed = writeUse(frame, source, initial);
        const input = writeAs(frame, source, initial, source.body.binding(node.binding).type, observed);
        declare(frame, source, node.binding, input);
    }
    complete(frame, source, node.complete);
}

export function writeDestructure(frame: mut<Frame>, source: Source, id: StatementRef, node: Destructure<Use>): void {
    const input = writeUse(frame, source, node.source);
    const type = source.body.expression(node.source.expression).type;
    const shape = source.layout.shapes.at(type);
    const dense = is<ArrayShape>(shape) ? !shape.packed && !shape.half : is<ListShape>(shape) && !shape.packed;
    const count = node.count;
    const skipped = node.skipped;
    const base = count === null ? input.value : frame.keep(input.value, "parts");
    if (count !== null) {
        const size = countOf(frame, source, type, base);
        declare(frame, source, count, new Stored(size, null));
    }
    let native = dense && skipped === null;
    let rest = false;
    let names = new IdList<Binding>();
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const slot = part.binding;
        if (
            (part.field !== null && part.field !== i) ||
            part.selector !== null ||
            slot === null ||
            frame.homes.key(slot) !== null ||
            source.body.binding(slot).mutable ||
            !quiet(frame, source, part.acquire)
        ) {
            native = false;
            break;
        }
        rest = part.rest;
        names.append(frame.homes.name(slot));
    }
    if (native) {
        const run = frame.link.tree.bindings.run(names);
        frame.statement(new ArrayPattern(run, rest, base));
    } else {
        const from = frame.keep(base, "parts");
        const data = is<ListShape>(shape) && shape.packed ? member(frame.link.tree, from, "data") : from;
        let holes = new IdList<Expression>();
        let named = new IdList<Expression>();
        let hasRest = false;
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            const part = rowAt(node.parts, i);
            const select: borrow<Use | null> = part.selector;
            const position = select === null ? integer(frame.link.tree, i) : writeUse(frame, source, select).value;
            const index = select === null ? position : frame.keep(position, "index");
            const field = part.field;
            const slot = part.binding;
            if (slot !== null) {
                let value: ExpressionId;
                if (field !== null && !is<ArrayShape>(shape) && !is<ListShape>(shape)) {
                    value = member(frame.link.tree, from, fieldRow(source, type, field).name);
                } else if (part.rest) {
                    hasRest = true;
                    if (skipped !== null) {
                        const gaps = skippedItems(frame, from, holes, true);
                        declare(frame, source, skipped, new Stored(gaps, null));
                    }
                    value = restValue(frame, shape, from, i);
                } else {
                    if (skipped !== null) {
                        named.append(index);
                    }
                    value = frame.link.tree.addExpression(new Element(data, index));
                    if (count !== null) {
                        const exists = binary(frame.link.tree, operatorLess, index, frame.homes.value(count));
                        const absent = nothing(frame.link.tree);
                        value = frame.link.tree.addExpression(new Choice(exists, value, absent));
                    }
                }
                declare(frame, source, slot, new Stored(value, null));
            } else if (skipped !== null) {
                holes.append(index);
            }
            complete(frame, source, part.acquire);
        }
        if (skipped !== null && !hasRest) {
            const items = skippedItems(frame, from, named, false);
            declare(frame, source, skipped, new Stored(items, null));
        }
    }
    complete(frame, source, node.complete);
}

export function writePatternCheck(frame: mut<Frame>, source: Source, id: StatementRef, node: PatternCheck<Use>): void {
    const limit = writeUse(frame, source, node.limit);
    frame.effect(limit.value);
    bounds(frame, source, node.check, null);
    complete(frame, source, node.check);
    const delivery = node.delivery;
    if (delivery !== null) {
        const input = new Stored(frame.homes.value(delivery.staged), frame.homes.key(delivery.staged));
        declare(frame, source, delivery.binding, input);
        complete(frame, source, delivery.acquire);
    }
}

function replacementValue(frame: mut<Frame>, source: Source, node: Store<Use>): Stored {
    const target = source.body.expression(node.place.expression).type;
    const input = writeUse(frame, source, node.value);
    return writeAs(frame, source, node.value, target, input);
}

export function writeStore(frame: mut<Frame>, source: Source, id: StatementRef, node: Store<Use>): void {
    const destination = selectedAddress(frame, source, node.place);
    const previous = node.previous;
    if (previous !== null) {
        const old = content(frame.link.tree, destination);
        const event = eventAt(source.body, previous.old);
        const type = source.body.binding(previous.saved).type;
        const input = is<Observe>(event.phase) ? copied(frame.link, source.layout, type, old) : old;
        declare(frame, source, previous.saved, new Stored(input, null));
        complete(frame, source, previous.old);
    }
    const condition = node.condition;
    if (condition === null) {
        const value = replacementValue(frame, source, node);
        replace(frame, source, node, destination, value);
        return;
    }
    const old = content(frame.link.tree, destination);
    const before = quiet(frame, source, condition.old) ? old : frame.keep(old, "old");
    complete(frame, source, condition.old);
    const saved = decision(frame, source, condition.decision, new Stored(before, null), condition.presence);
    const known = knownDecision(frame, source, condition.decision);
    if (known !== null) {
        frame.effect(saved.value);
        if (known === condition.when) {
            const value = replacementValue(frame, source, node);
            replace(frame, source, node, destination, value);
        }
        return;
    }
    const test = condition.presence ? present(frame.link.tree, saved.value) : saved.value;
    const branch = condition.when ? test : unary(frame.link.tree, operatorNot, test);
    frame.enterArm();
    const value = replacementValue(frame, source, node);
    replace(frame, source, node, destination, value);
    const items = frame.leaveArm();
    const yes = frame.link.tree.block(items);
    frame.statement(new If(branch, yes, null));
}

export function writeUpdate(frame: mut<Frame>, source: Source, id: StatementRef, node: Update<Use>): void {
    const target = selectedAddress(frame, source, node.place);
    let before = content(frame.link.tree, target);
    const saved = node.saved;
    if (saved !== null) {
        const home = frame.homes.base(saved);
        const name = frame.homes.name(saved);
        frame.statement(new Constant(name, before));
        before = home;
    }
    frame.enter();
    complete(frame, source, node.old);
    const input = writeUse(frame, source, node.right);
    const right = frame.leave();
    const point = eventAt(source.body, node.compute);
    const protects = explicitWork(frame, source, point, failed);
    const old = saved !== null || (right.count() === 0 && !protects) ? before : frame.keep(before, "old");
    for (let i: uint32 = 0; i < right.count(); i += 1) {
        frame.include(right.at(i));
    }
    const operand = protects ? frame.keep(input.value, "right") : input.value;
    const site = point.check === null ? null : new FaultSite(node.operation.operator.label, point.site);
    frame.enter();
    const operation = arithmetic(frame, node.operation, old, operand, site);
    const value = protectedOperation(frame, source, point, new Stored(operation, null), false).value;
    const computed = quiet(frame, source, node.compute) ? value : frame.keep(value, "next");
    complete(frame, source, node.compute);
    replace(frame, source, node, target, new Stored(computed, null));
}

export function writeSplit(frame: mut<Frame>, source: Source, id: StatementRef, node: Split<Use>): void {
    const sourceValue = writeValue(frame, source, node.source);
    const base = frame.keep(sourceValue, "source");
    const boundary = writeUse(frame, source, node.at);
    const at = frame.keep(boundary.value, "boundary");
    const type = source.body.expression(node.source.expression).type;
    const whole = new Whole(frame, source, type, base);
    const begin = eventAt(source.body, node.begin);
    if (begin.reachable && canFail(begin)) {
        frame.enter();
        const zero = integer(frame.link.tree, 0);
        whole.check(frame, zero, at, new FaultSite("Split", begin.site));
        const check = frame.leave();
        const body = frame.link.tree.block(check);
        protectedWork(frame, source, body, begin, null);
    } else {
        nativeStep(frame, source, begin, failed);
    }
    const first = whole.before(frame, at);
    declare(frame, source, node.left, new Stored(first, null));
    complete(frame, source, node.begin);
    const second = whole.after(frame, at, null);
    declare(frame, source, node.right, new Stored(second, null));
    complete(frame, source, node.end);
}

export function writeBranch(frame: mut<Frame>, source: Source, id: StatementRef, node: Branch<Use>): void {
    const given = writeUse(frame, source, node.test);
    const test = decision(frame, source, node.test, given, false);
    const known = knownDecision(frame, source, node.test.decision);
    if (known !== null) {
        frame.effect(test.value);
        const selected = known ? node.yes : node.no;
        if (selected !== null) {
            const chosen = block(frame, source, selected);
            frame.statement(new Group(null, chosen));
        }
        return;
    }
    const yes = block(frame, source, node.yes);
    const other = node.no;
    const no = other === null ? null : block(frame, source, other);
    frame.statement(new If(test.value, yes, no));
}

function terminalMiss(node: Choose<Use>, position: uint32): boolean {
    const miss = node.miss;
    return (
        miss !== null &&
        position + 1 === rowCount(node.arms) &&
        rowAt(node.arms, position).body.position === miss.position
    );
}

export function writeChoose(frame: mut<Frame>, source: Source, id: StatementRef, node: Choose<Use>): void {
    const given = writeUse(frame, source, node.subject);
    if (!simple(node)) {
        frame.effect(given.value);
        return guarded(frame, source, node);
    }
    const miss = node.miss;
    const other = miss === null ? null : block(frame, source, miss);
    let next: Id<Case> | null = null;
    for (let i = rowCount(node.arms); i > 0; i -= 1) {
        const arm = rowAt(node.arms, i - 1);
        const labels: borrow<List<ConstantId> | null> = arm.constants;
        if (labels === null || rowCount(labels) === 0) {
            continue;
        }
        frame.emission.labels(source.body, source.cleanup, id, i - 1);
        if (terminalMiss(node, i - 1)) {
            continue;
        }
        const body = block(frame, source, arm.body);
        const count = rowCount(labels);
        for (let j = count; j > 0; j -= 1) {
            const key = constantValue(frame.link, source.program, source.layout, rowAt(labels, j - 1));
            next = frame.link.tree.cases.add(new Case(key, j === count ? body : null, next));
        }
    }
    if (next === null) {
        frame.effect(given.value);
        if (other !== null) {
            frame.statement(new Group(null, other));
        }
    } else {
        frame.statement(new Switch(given.value, next, other));
    }
}

export function writeLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: Loop<Use>): void {
    const initial = node.initial;
    if (initial !== null) {
        writeStatement(frame, source, initial);
    }
    const step = node.step;
    let condition: ExpressionId | null = null;
    frame.enter();
    if (!node.testAfterBody) {
        condition = loopTest(frame, source, node);
    }
    loopBody(frame, source, id, node.body);
    complete(frame, source, node.onContinue);
    if (step !== null) {
        writeStatement(frame, source, step);
    }
    if (node.testAfterBody) {
        condition = loopTest(frame, source, node);
    }
    const items = frame.leave();
    const code = frame.link.tree.block(items);
    const loop = usedLabel(frame, id, false);
    if (node.testAfterBody && condition !== null) {
        frame.statement(new DoWhile(loop, code, condition));
    } else {
        frame.statement(new Repeat(loop, condition, null, code, null));
    }
    complete(frame, source, node.onBreak);
}

export function writeTraversal(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    node: Traversal<Use, Suspension, ItemDelivery>,
): void {
    const input = writeUse(frame, source, node.source);
    request(frame, source, node, input);
}

function finalizerBlock(frame: mut<Frame>, source: Source, id: StatementRef): Block {
    const outer = frame.active;
    frame.active = id;
    const result = block(frame, source, id);
    frame.active = outer;
    return result;
}

export function writeProtected(frame: mut<Frame>, source: Source, id: StatementRef, node: Protected): void {
    const handler = node.handler;
    const catches = handler !== null && source.body.statement(handler.body).reachable;
    // The finalizer determines whether incoming edges must save a selector.
    const last = node.finalizer;
    let finalizer: Block | null = null;
    if (last !== null && source.body.statement(last).reachable) {
        frame.finalizerDepth.insert(last.position, 0, frame.handlers.count());
        finalizer = finalizerBlock(frame, source, last);
    }
    if (handler !== null && catches) {
        frame.handlers.append(handler.body.position);
    }
    const body = block(frame, source, node.body);
    let name: Id<Binding> | null = null;
    let caught: Block | null = null;
    if (handler !== null && catches) {
        const current = frame.handlers.pop();
        const bypass = frame.bypasses.lookup(current, 0);
        if (bypass !== null) {
            const initial = frame.link.tree.addExpression(new TruthLiteral(false));
            frame.statement(new Variable(new Id<Binding>(bypass), initial));
        }
        const guarded = node.offers.body;
        const error = handler.error;
        const boxed = error !== null && cell(source.program.types, binding(source.body, error));
        if (error !== null && !boxed) {
            name = frame.homes.name(error);
        } else if (boxed || guarded || bypass !== null) {
            name = frame.link.tree.bindings.add(new Binding("caught"));
        }
        frame.enter();
        if (bypass !== null && name !== null) {
            const test = reference(frame.link.tree, new Id<Binding>(bypass));
            const thrown = reference(frame.link.tree, name);
            frame.enter();
            frame.statement(new Raise(thrown));
            const failure = frame.leave();
            const rethrow = frame.link.tree.block(failure);
            frame.statement(new If(test, rethrow, null));
        }
        if (guarded && name !== null) {
            bypassClosed(frame, name);
        }
        if (boxed && error !== null && name !== null) {
            const given = reference(frame.link.tree, name);
            declare(frame, source, error, new Stored(given, null));
        }
        writeStatement(frame, source, handler.body);
        const items = frame.leave();
        caught = frame.link.tree.block(items);
    }
    const reachesClose = node.offers.body || node.offers.handler;
    if (finalizer !== null && reachesClose && (node.leavesFinalizer || node.offers.finalizer)) {
        finalizer = preserveClose(frame, finalizer);
    }
    if (caught !== null) {
        frame.statement(new Protect(body, new Caught(name, caught, finalizer)));
    } else if (finalizer !== null) {
        frame.statement(new Protect(body, new Finalized(finalizer)));
    } else {
        frame.statement(new Group(null, body));
    }
    complete(frame, source, node.after);
}

export function writeReturnValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ReturnValue<Use>): void {
    const value: borrow<Use | null> = node.value;
    if (value === null) {
        leave(frame, source, id);
        frame.statement(new Return(null));
        return;
    }
    const raw = transferUse(frame, source, value);
    const contract = source.body.signature.result.type;
    const outputType = is<Task>(source.body.form) ? source.program.types.argument(contract, 0) : contract;
    const result = writeAs(frame, source, value, outputType, raw);
    const key = result.key;
    const output = frame.outputKey;
    if (key !== null && output !== null) {
        const keys = reference(frame.link.tree, output);
        const zero = integer(frame.link.tree, 0);
        const dest = frame.link.tree.addExpression(new Element(keys, zero));
        const write = frame.link.tree.addExpression(new Assign(dest, key));
        frame.effect(write);
    }
    const returned = exitingValue(frame, source, id, result, value.save);
    frame.statement(new Return(returned));
}

export function writeThrowValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ThrowValue<Use>): void {
    const error = writeUse(frame, source, node.error);
    const held = exitingValue(frame, source, id, error, node.error.save);
    frame.statement(new Raise(held));
}

export function writeBreakLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: BreakLoop): void {
    leave(frame, source, id);
    jump(frame, source, node.loop, false);
}

export function writeContinueLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: ContinueLoop): void {
    leave(frame, source, id);
    jump(frame, source, node.loop, true);
}

export function writeCloseBody(frame: mut<Frame>, source: Source, id: StatementRef, node: CloseBody): void {
    leave(frame, source, id);
    frame.statement(new Return(null));
}

export function writeOffer(frame: mut<Frame>, source: Source, id: StatementRef, node: Offer<Use, Suspension>): void {
    const item = writeUse(frame, source, node.value);
    const type = source.program.types.argument(source.body.signature.result.type, 0);
    const value = writeAs(frame, source, node.value, type, item);
    const waiting: borrow<Suspension> = node.waiting;
    if (is<AsyncSequence>(source.body.form)) {
        const event = eventAt(source.body, waiting.point);
        checkResults(frame, source, event);
    }
    let held = value.value;
    if (source.layout.releasing.has(type)) {
        // A closed transfer can end the converted offer before its delivery.
        let named = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(waiting.cases); i += 1) {
            const home = rowAt(waiting.cases, i).offer;
            if (home !== null && named.insert(home.position, 0, 0) === null) {
                declare(frame, source, home, new Stored(held, null));
                held = frame.homes.value(home);
            }
        }
    }
    complete(frame, source, node.transfer);
    suspend(frame, source, waiting);
    const offer = frame.link.tree.addExpression(new YieldValue(held));
    frame.enter();
    beginClose(frame);
    closePaused(frame, source, waiting);
    const end = frame.leave();
    if (end.count() === 0) {
        frame.effect(offer);
    } else {
        const resumed = frame.link.tree.bindings.add(new Binding("resumed"));
        const no = frame.link.tree.addExpression(new TruthLiteral(false));
        frame.statement(new Variable(resumed, no));
        const flag = reference(frame.link.tree, resumed);
        frame.enter();
        frame.effect(offer);
        const yes = frame.link.tree.addExpression(new TruthLiteral(true));
        const write = frame.link.tree.addExpression(new Assign(flag, yes));
        frame.effect(write);
        const items = frame.leave();
        const body = frame.link.tree.block(items);
        frame.enter();
        const closing = unary(frame.link.tree, operatorNot, flag);
        const cleanup = frame.link.tree.block(end);
        frame.statement(new If(closing, cleanup, null));
        const final = frame.leave();
        const after = frame.link.tree.block(final);
        frame.statement(new Protect(body, new Finalized(after)));
    }
    resume(frame, source, waiting);
}

function selected(frame: mut<Frame>, source: Source, id: StatementRef): void {
    const row = source.body.statement(id);
    const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = row.kind;
    if (is<Sequence>(kind)) {
        return writeSequence(frame, source, id, kind);
    }
    if (is<Evaluate<Use>>(kind)) {
        return writeEvaluate(frame, source, id, kind);
    }
    if (is<Declare<Use>>(kind)) {
        return writeDeclare(frame, source, id, kind);
    }
    if (is<Destructure<Use>>(kind)) {
        return writeDestructure(frame, source, id, kind);
    }
    if (is<PatternCheck<Use>>(kind)) {
        return writePatternCheck(frame, source, id, kind);
    }
    if (is<Store<Use>>(kind)) {
        return writeStore(frame, source, id, kind);
    }
    if (is<Update<Use>>(kind)) {
        return writeUpdate(frame, source, id, kind);
    }
    if (is<Split<Use>>(kind)) {
        return writeSplit(frame, source, id, kind);
    }
    if (is<Branch<Use>>(kind)) {
        return writeBranch(frame, source, id, kind);
    }
    if (is<Choose<Use>>(kind)) {
        return writeChoose(frame, source, id, kind);
    }
    if (is<Loop<Use>>(kind)) {
        return writeLoop(frame, source, id, kind);
    }
    if (is<Traversal<Use, Suspension, ItemDelivery>>(kind)) {
        return writeTraversal(frame, source, id, kind);
    }
    if (is<Protected>(kind)) {
        return writeProtected(frame, source, id, kind);
    }
    if (is<ReturnValue<Use>>(kind)) {
        return writeReturnValue(frame, source, id, kind);
    }
    if (is<ThrowValue<Use>>(kind)) {
        return writeThrowValue(frame, source, id, kind);
    }
    if (is<BreakLoop>(kind)) {
        return writeBreakLoop(frame, source, id, kind);
    }
    if (is<ContinueLoop>(kind)) {
        return writeContinueLoop(frame, source, id, kind);
    }
    if (is<CloseBody>(kind)) {
        return writeCloseBody(frame, source, id, kind);
    }
    if (is<Offer<Use, Suspension>>(kind)) {
        return writeOffer(frame, source, id, kind);
    }
    throw new Error("Unknown selected statement");
}

export function block(frame: mut<Frame>, source: Source, id: StatementRef): Block {
    frame.enter();
    writeStatement(frame, source, id);
    const items = frame.leave();
    return frame.link.tree.block(items);
}

function exitingValue(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    result: Stored,
    saved: BindingRef | null,
): ExpressionId {
    frame.enter();
    const payload = leave(frame, source, id);
    const cleanup = frame.leave();
    if (cleanup.count() === 0) {
        return result.value;
    }
    let returned: ExpressionId;
    if (payload === null) {
        returned = frame.keep(result.value, "result");
    } else {
        if (saved === null || saved.position !== payload.position) {
            storeSlot(frame, source, payload, result, true);
        }
        returned = result.key === null ? frame.homes.value(payload) : frame.homes.base(payload);
    }
    for (let i: uint32 = 0; i < cleanup.count(); i += 1) {
        frame.include(cleanup.at(i));
    }
    return returned;
}

function leave(frame: mut<Frame>, source: Source, id: StatementRef): BindingRef | null {
    const events: borrow<List<Event>> = source.body.statement(id).events;
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (!event.reachable) {
            continue;
        }
        if (is<Convert | Install>(event.phase)) {
            complete(frame, source, event.point);
        }
        if (is<Leave>(event.phase)) {
            if (is<Task>(source.body.form)) {
                checkResults(frame, source, event);
            }
            writeSignal(frame, source, event, left, null);
            return exitPayload(event);
        }
    }
    return null;
}

function selectedAddress(frame: mut<Frame>, source: Source, use: Use): Address {
    const selected = writeUse(frame, source, use);
    return selectPlace(frame, source, use, selected);
}

function loopTest(frame: mut<Frame>, source: Source, loop: Loop<Use>): ExpressionId | null {
    const test: borrow<Use | null> = loop.test;
    if (test === null) {
        return null;
    }
    frame.enter();
    const raw = writeUse(frame, source, test);
    const value = decision(frame, source, test, raw, false);
    const prefix = frame.leave();
    if (prefix.count() === 0) {
        return value.value;
    }
    for (let i: uint32 = 0; i < prefix.count(); i += 1) {
        frame.include(prefix.at(i));
    }
    const done = unary(frame.link.tree, operatorNot, value.value);
    frame.enter();
    frame.statement(new Break(null));
    const items = frame.leave();
    const body = frame.link.tree.block(items);
    frame.statement(new If(done, body, null));
    return null;
}

export function loopBody(frame: mut<Frame>, source: Source, id: StatementRef, body: StatementRef): void {
    frame.enter();
    writeStatement(frame, source, body);
    const items = frame.leave();
    const step = usedLabel(frame, id, true);
    if (step !== null) {
        const code = frame.link.tree.block(items);
        frame.statement(new Group(step, code));
        return;
    }
    for (let i: uint32 = 0; i < items.count(); i += 1) {
        frame.include(items.at(i));
    }
}

function simple(node: Choose<Use>): boolean {
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        if (arm.guard !== null || (rowCount(arm.keys) !== 0 && arm.constants === null)) {
            return false;
        }
    }
    return true;
}

function guarded(frame: mut<Frame>, source: Source, node: Choose<Use>): void {
    const done = frame.link.tree.labels.add(new Label());
    frame.enter();
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        if (rowCount(arm.keys) === 0) {
            continue;
        }
        const matched = frame.link.tree.bindings.add(new Binding("matched"));
        const no = frame.link.tree.addExpression(new TruthLiteral(false));
        frame.statement(new Variable(matched, no));
        const flag = reference(frame.link.tree, matched);
        for (let j: uint32 = 0; j < rowCount(arm.keys); j += 1) {
            frame.enter();
            const use = rowAt(arm.keys, j);
            const raw = writeUse(frame, source, use);
            const key = decision(frame, source, use, raw, false);
            const set = frame.link.tree.addExpression(new Assign(flag, key.value));
            frame.effect(set);
            const items = frame.leave();
            const assign = frame.link.tree.block(items);
            const test = unary(frame.link.tree, operatorNot, flag);
            frame.statement(new If(test, assign, null));
        }
        frame.enter();
        const guard: borrow<Use | null> = arm.guard;
        const raw = guard === null ? null : writeUse(frame, source, guard);
        const test = guard === null || raw === null ? null : decision(frame, source, guard, raw, false);
        if (terminalMiss(node, i)) {
            if (test !== null) {
                frame.effect(test.value);
            }
        } else {
            frame.enter();
            writeStatement(frame, source, arm.body);
            frame.statement(new Break(done));
            const body = frame.leave();
            const selected = frame.link.tree.block(body);
            frame.statement(test === null ? new Group(null, selected) : new If(test.value, selected, null));
        }
        const branch = frame.leave();
        if (branch.count() !== 0) {
            const take = frame.link.tree.block(branch);
            frame.statement(new If(flag, take, null));
        }
    }
    const miss = node.miss;
    if (miss !== null) {
        writeStatement(frame, source, miss);
    }
    const items = frame.leave();
    const result = frame.link.tree.block(items);
    frame.statement(new Group(done, result));
}

function restValue(frame: mut<Frame>, shape: Shape, value: ExpressionId, first: uint32): ExpressionId {
    const count = integer(frame.link.tree, first);
    let args = new IdList<Expression>();
    if (is<ListShape>(shape)) {
        if (first !== 0) {
            if (shape.packed) {
                args.append(value);
                args.append(count);
                const drop = frame.link.invoke(runtimeDropBytes, args);
                frame.effect(drop);
            } else {
                args.append(integer(frame.link.tree, 0));
                args.append(count);
                const drop = invokeMember(frame.link.tree, value, "splice", args);
                frame.effect(drop);
            }
        }
        return value;
    }
    args.append(count);
    const tail = invokeMember(frame.link.tree, value, "slice", args);
    if (is<ArrayShape>(shape) && shape.packed) {
        return frame.link.invoke1(runtimeMakeBytes, tail);
    }
    if (is<ArrayShape>(shape) && shape.half) {
        const array = frame.link.tree.addExpression(intrinsicArray);
        let inputs = new IdList<Expression>();
        inputs.append(tail);
        return invokeMember(frame.link.tree, array, "from", inputs);
    }
    return tail;
}

function skippedItems(
    frame: mut<Frame>,
    value: ExpressionId,
    positions: IdList<Expression>,
    rest: boolean,
): ExpressionId {
    let args = new IdList<Expression>();
    args.append(value);
    args.append(list(frame.link.tree, positions));
    return frame.link.invoke(rest ? runtimeGaps : runtimeLeaveOut, args);
}

export function request(frame: mut<Frame>, source: Source, loop: Walk, collection: Stored): void {
    const target = loop.request.node;
    if (!is<StatementRef>(target)) {
        throw new Error("Traversal request outside its statement");
    }
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    const type = source.body.expression(loop.source.expression).type;
    const shape = source.layout.shapes.at(type);
    const direct = nativeElements(frame, source, loop, shape);
    const sequence = direct || is<Cursor<Use>>(protocol) ? collection.value : frame.keep(collection.value, "items");
    const explicit = loop.close !== null && is<Cursor<Use>>(protocol);
    if (explicit) {
        frame.enter();
    }
    frame.enter();
    const controlled = controlledRequest(frame, source, loop);
    if (!controlled) {
        nativeRequest(frame, source, loop);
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
    const exit = usedLabel(frame, target, false);
    const separate = !controlled && exit !== null && exhaustionWork(frame, source, loop);
    if (separate) {
        frame.enter();
    }
    const name = separate ? null : exit;
    if (iterator !== null) {
        frame.statement(new ForOf(name, iterator, sequence, block, loop.waiting !== null));
    } else {
        frame.statement(new Repeat(name, test, null, block, index));
    }
    if (!controlled) {
        exhaust(frame, source, loop);
    }
    if (separate) {
        const normal = frame.leave();
        const region = frame.link.tree.block(normal);
        frame.statement(new Group(exit, region));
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
