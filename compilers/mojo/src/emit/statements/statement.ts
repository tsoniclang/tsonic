import { splitOwner, replace, storeInput } from "./stores.js";
import {
    checkedOperation,
    returnScalar,
    follow,
    checkAt,
    complete,
    leaving,
    openLoop,
    finishLoop,
    loopJump,
} from "./exits.js";
import { sameNode, samePoint, type Point, type StatementRef } from "@core/bodies/structure";
import { decide, handled, disposition } from "../frame/signals.js";
import {
    signalLeft,
    signalCompleted,
    Ordinary,
    Task,
    ConstructorBody,
    type Invocation,
} from "@program/targets/control/bodies";
import {
    holdsResult,
    reserveWaiting,
    restoreSelected,
    restore,
    finishWaiting,
    nativeSelector,
} from "../values/guard.js";
import { movedOut } from "../slots/moved.js";
import { kindSlice, kindNever, kindVoid } from "@types/domains/domains";
import {
    runtimeUnreached,
    runtimeTailof,
    runtimeFirstpart,
    runtimeSecondpart,
    runtimeCheckindex,
} from "../../runtime/catalog.js";
import { runtimeCall2, runtimeCall3 } from "../adapters/apply.js";
import {
    take,
    invoke0,
    reference,
    method0,
    type ExpressionId,
    integer,
    binary,
    unary,
    truth,
} from "../frame/expression.js";
import { Subscript } from "../../tree/expression.js";
import {
    Producer,
    type Handler as CatchSuite,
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
import {
    Impossible,
    Outcomes,
    ReturnResult,
    type Outcome,
    Path,
    Normal,
    ContinueHere,
    type ItemDelivery,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import { deliveredType, reserveHome, save, projectField } from "../expressions/places.js";
import {
    Inferred,
    Assign,
    Evaluate as Discard,
    If,
    While,
    Raise,
    Return,
    Variable,
    Handler,
    Protect,
    jumpBreak,
} from "../../tree/statement.js";
import { ActiveRow, FinalRoute, ReturnSlot, holding, heldAs, type Frame } from "../frame/frame.js";
import { branch, childBlock, returning, atEntry, freshPrefix, finishStep, offer } from "../suspension/resume.js";
import { unionInput } from "../values/union.js";
import { counted, viewed } from "../adapters/view.js";
import { Binding } from "../../tree/binding.js";
import { scalar } from "../../layout/union.js";
import { valueType } from "../types/typing.js";
import { lexicalEnds, beginIntervals, endIntervals } from "../cleanup/ordered.js";
import { plainType } from "../../layout/shape.js";
import { armOut } from "../values/arm.js";
import { enterCleanup, enterScope } from "../cleanup/entries.js";
import { type ExpressionKind, Projection, Field, SharedField, Read, Literal } from "@core/bodies/expressions";
import { writeKeys, writeExpression, required, writeUse } from "../expressions/expression.js";
import { Error, type borrow, is, type uint32, type mut } from "@platform/core";
import { outcomesAt, eventAt } from "../frame/events.js";
import { operatorOr, operatorEqual, operatorIsNot, operatorNot } from "../../tree/operator.js";
import type { ConstantId } from "@core/storage/constant";
import { type List, rowAt, rowCount, appendRow, popRow } from "@platform/list";
import { constantOperand } from "../values/constant.js";
import type { Reading } from "../frame/source.js";
import { deviceSplit } from "../adapters/slice.js";
import { needsFrame } from "../../selection/frames.js";
import type { Block } from "../../tree/block.js";
import { absent } from "../../tree/literal.js";
import { arithmetic } from "../values/number.js";
import { request } from "./iteration.js";

export function writeStatement(reading: Reading, frame: mut<Frame>, id: StatementRef): void {
    if (!reading.body.statement(id).reachable) {
        return;
    }
    writeStatementForm(reading, frame, id);
}
function writeStatementForm(reading: Reading, frame: mut<Frame>, id: StatementRef): void {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(id).kind;
    if (is<Sequence>(node)) {
        return writeSequence(reading, frame, id, node);
    }
    if (is<Evaluate<Use>>(node)) {
        return writeEvaluate(reading, frame, id, node);
    }
    if (is<Declare<Use>>(node)) {
        return writeDeclare(reading, frame, id, node);
    }
    if (is<Destructure<Use>>(node)) {
        return writeDestructure(reading, frame, id, node);
    }
    if (is<PatternCheck<Use>>(node)) {
        return writePatternCheck(reading, frame, id, node);
    }
    if (is<Store<Use>>(node)) {
        return writeStore(reading, frame, id, node);
    }
    if (is<Update<Use>>(node)) {
        return writeUpdate(reading, frame, id, node);
    }
    if (is<Split<Use>>(node)) {
        return writeSplit(reading, frame, id, node);
    }
    if (is<Branch<Use>>(node)) {
        return writeBranch(reading, frame, id, node);
    }
    if (is<Choose<Use>>(node)) {
        return writeChoose(reading, frame, id, node);
    }
    if (is<Loop<Use>>(node)) {
        return writeLoop(reading, frame, id, node);
    }
    if (is<Traversal<Use, Suspension, ItemDelivery>>(node)) {
        return writeTraversal(reading, frame, id, node);
    }
    if (is<Protected>(node)) {
        return writeProtected(reading, frame, id, node);
    }
    if (is<ReturnValue<Use>>(node)) {
        return writeReturnValue(reading, frame, id, node);
    }
    if (is<ThrowValue<Use>>(node)) {
        return writeThrowValue(reading, frame, id, node);
    }
    if (is<BreakLoop>(node)) {
        return writeBreakLoop(reading, frame, id, node);
    }
    if (is<ContinueLoop>(node)) {
        return writeContinueLoop(reading, frame, id, node);
    }
    if (is<CloseBody>(node)) {
        return writeCloseBody(reading, frame, id, node);
    }
    return writeOffer(reading, frame, id, node);
}

function writeSequence(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Sequence): void {
    frame.enter(node.scope);
    const region = rowAt(reading.cleanup.regions, node.scope.position);
    const root = id.position === reading.body.root.position;
    const intervals: uint32 = root ? lexicalEnds(reading, frame, node) : 0;
    if (enterScope(frame, region, node.enter)) {
        freshPrefix(frame);
    }
    let remaining = intervals;
    if (intervals !== 0) {
        frame.terminal = node.scope;
        remaining = beginIntervals(reading, frame, node.scope, remaining, null);
    }
    complete(reading, frame, node.enter);
    for (let i: uint32 = 0; i < rowCount(node.children); i += 1) {
        const child = rowAt(node.children, i);
        writeStatement(reading, frame, child);
        if (remaining !== 0) {
            remaining = beginIntervals(reading, frame, node.scope, remaining, child);
        }
    }
    const exit = eventAt(reading.body, node.fallthrough);
    if (exit.reachable) {
        const answers = outcomesAt(exit, frame.contextAt(exit));
        const edge: borrow<Outcome | null> = answers.left === null ? answers.completed : answers.left;
        if (
            root &&
            edge === null &&
            is<Ordinary>(reading.body.form) &&
            !reading.program.types.kind(reading.body.signature.result.type).same(kindVoid) &&
            frame.trailingIf()
        ) {
            const binding = frame.link.runtime(runtimeUnreached);
            const callee = reference(frame.link.tree, binding);
            const stop = invoke0(frame.link.tree, callee);
            frame.statement(new Discard(stop, true));
        }
        const depth = rowCount(frame.nativeRoutes);
        const grouped =
            depth !== 0 && sameNode(rowAt(frame.nativeRoutes, depth - 1).target, id) && answers.left === null;
        if (!exit.resumesWaiting && !grouped && edge !== null) {
            handled(reading, frame, exit, answers.left === null ? signalCompleted : signalLeft, disposition(edge));
        }
        if (exit.resumesWaiting || grouped) {
            finishWaiting(reading, frame, id, exit);
        } else if (
            root &&
            !needsFrame(reading.body) &&
            !is<Task>(reading.body.form) &&
            edge !== null &&
            is<Path>(edge) &&
            is<ReturnResult>(edge.transfer.pending.reason) &&
            (edge.transfer.pending.payload === null || is<ConstructorBody>(reading.body.form))
        ) {
            enterCleanup(reading, frame, edge.transfer, null);
        } else {
            follow(reading, frame, edge);
        }
        if (
            root &&
            needsFrame(reading.body) &&
            edge !== null &&
            (is<ContinueHere>(edge) || (is<Path>(edge) && is<Normal>(edge.transfer.pending.reason)))
        ) {
            finishStep(frame, null);
        }
    }
    if (intervals !== 0) {
        endIntervals(reading, frame, node.scope);
        frame.terminal = null;
    }
}

function writeEvaluate(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Evaluate<Use>): void {
    const value = writeUse(reading, frame, node.value);
    const saved = node.value.save;
    if (value !== null && (saved === null || rowAt(frame.storage, saved.position).type === null)) {
        frame.statement(new Discard(value, false));
    }
    complete(reading, frame, node.value.handoff);
}

function writeDeclare(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Declare<Use>): void {
    const initial: borrow<Use | null> = node.initial;
    if (initial === null) {
        const home = rowAt(frame.storage, node.binding.position);
        const type = home.type;
        if (type !== null && home.field === null) {
            if (frame.body.canSuspend || home.guarded) {
                reserveHome(frame, node.binding);
            } else {
                const name = frame.name(node.binding);
                frame.statement(new Variable(name, type, null));
            }
        }
    } else {
        const value = writeUse(reading, frame, initial);
        if (value === null) {
            return;
        }
        const input = deliveredType(reading, initial);
        const target = reading.body.binding(node.binding);
        const given = unionInput(frame, input, target.type, target.mode.owned(), value);
        save(reading, frame, node.binding, given);
        if (!samePoint(initial.handoff, node.complete)) {
            complete(reading, frame, initial.handoff);
        }
    }
    complete(reading, frame, node.complete);
}

function writeDestructure(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Destructure<Use>): void {
    const value = required(reading, frame, node.source);
    const type = reading.body.expression(node.source.expression).type;
    const base = node.source.save !== null ? value : frame.temporary(value, !node.source.mode.owned());
    const count = node.count;
    if (count !== null) {
        const size = counted(frame.link, base);
        save(reading, frame, count, size);
    }
    const skipped = node.skipped;
    if (skipped !== null && node.source.mode.owned()) {
        splitOwner(reading, frame, node, base, skipped);
        complete(reading, frame, node.complete);
        return;
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const key: borrow<Use | null> = part.selector;
        const field = part.field;
        const position = field ?? i;
        const index = key === null ? integer(frame.link.tree, position) : required(reading, frame, key);
        const binding = part.binding;
        if (binding !== null) {
            let item = base;
            if (part.rest) {
                const view = viewed(frame.link, type, base);
                const target = reading.body.binding(binding);
                item = runtimeCall2(frame.link, target.mode.owned() ? runtimeTailof : runtimeSecondpart, view, index);
            } else if (field !== null) {
                item = projectField(frame, type, field, base);
            } else {
                item = frame.link.tree.addExpression(new Subscript(base, index));
            }
            save(reading, frame, binding, item);
        }
        complete(reading, frame, part.acquire);
    }
    complete(reading, frame, node.complete);
}

function writePatternCheck(reading: Reading, frame: mut<Frame>, id: StatementRef, node: PatternCheck<Use>): void {
    const count = required(reading, frame, node.limit);
    const index = integer(frame.link.tree, node.index);
    const event = eventAt(reading.body, node.check);
    const site = frame.link.place(event.site);
    const check = runtimeCall3(frame.link, runtimeCheckindex, index, count, site);
    checkedOperation(reading, frame, event, check, null);
    complete(reading, frame, node.check);
    const delivery = node.delivery;
    if (delivery !== null) {
        const input = frame.local(delivery.staged);
        const union = reading.body.binding(delivery.staged).type;
        const target = reading.body.binding(delivery.binding).type;
        const taken = movedOut(frame.link, union, input);
        const value = armOut(frame.link, union, target, taken);
        save(reading, frame, delivery.binding, value);
        complete(reading, frame, delivery.acquire);
    }
}

function writeStore(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Store<Use>): void {
    let place = required(reading, frame, node.place);
    const previous = node.previous;
    if (previous !== null) {
        place = frame.temporary(place, true);
        const row = reading.body.binding(previous.saved);
        const copy = row.mode.owned() && !plainType(reading.program, row.type);
        const old = copy ? method0(frame.link.tree, place, "copy") : place;
        save(reading, frame, previous.saved, old);
        complete(reading, frame, previous.old);
    }
    const condition = node.condition;
    if (condition === null) {
        const observed = writeUse(reading, frame, node.value);
        if (observed === null) {
            return;
        }
        const value = storeInput(reading, frame, node, observed);
        if (!replace(reading, frame, node, place, value)) {
            complete(reading, frame, node.install);
        }
        return;
    }
    const old = frame.temporary(place, true);
    complete(reading, frame, condition.old);
    let test = old;
    if (condition.presence) {
        const none = frame.link.tree.addExpression(absent);
        test = binary(frame.link.tree, operatorIsNot, old, none);
    }
    if (!condition.when) {
        test = unary(frame.link.tree, operatorNot, test);
    }
    decide(reading, frame, condition.decision);
    frame.begin();
    const observed = writeUse(reading, frame, node.value);
    if (observed !== null) {
        const value = storeInput(reading, frame, node, observed);
        if (!replace(reading, frame, node, old, value)) {
            complete(reading, frame, node.install);
        }
    }
    const body = frame.end();
    frame.statement(new If(test, body, null));
    complete(reading, frame, condition.decision);
}

function writeUpdate(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Update<Use>): void {
    const place = required(reading, frame, node.place);
    const base = reading.body.expression(node.place.expression);
    const projection: borrow<ExpressionKind<Use, Invocation, Suspension>> = base.kind;
    let direct = is<Read>(projection);
    if (is<Projection<Use>>(projection)) {
        direct =
            (is<Field>(projection.part) || is<SharedField>(projection.part)) &&
            is<Read>(reading.body.expression(projection.base.expression).kind);
    }
    const simple =
        is<Literal>(reading.body.expression(node.right.expression).kind) ||
        is<Read>(reading.body.expression(node.right.expression).kind);
    const target = direct ? place : frame.temporary(place, true);
    const saved = node.saved;
    let left = target;
    if (saved !== null) {
        left = save(reading, frame, saved, target);
    } else if (!simple) {
        left = frame.temporary(target, false);
    }
    complete(reading, frame, node.old);
    const right = required(reading, frame, node.right);
    const event = eventAt(reading.body, node.compute);
    const site = frame.link.place(event.site);
    const computed = arithmetic(frame.link, node.operation, left, right, site);
    const type = reading.body.expression(node.place.expression).type;
    const value = checkedOperation(reading, frame, event, computed, type);
    complete(reading, frame, node.compute);
    if (!replace(reading, frame, node, target, value)) {
        complete(reading, frame, node.install);
    }
}

function writeSplit(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Split<Use>): void {
    const source = required(reading, frame, node.source);
    const type = reading.body.expression(node.source.expression).type;
    const base = frame.temporary(source, !reading.program.types.kind(type).same(kindSlice));
    const at = required(reading, frame, node.at);
    const point = frame.temporary(at, false);
    if (frame.link.inDevice()) {
        deviceSplit(reading, frame, node, base, point);
        complete(reading, frame, node.end);
        return;
    }
    checkAt(reading, frame, node.begin, base);
    const left = runtimeCall2(frame.link, runtimeFirstpart, base, point);
    save(reading, frame, node.left, left);
    const right = runtimeCall2(frame.link, runtimeSecondpart, base, point);
    save(reading, frame, node.right, right);
    complete(reading, frame, node.end);
}

function writeBranch(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Branch<Use>): void {
    const test = required(reading, frame, node.test);
    const other = node.no;
    let noLive = other === null || reading.body.statement(other).reachable;
    const decision = node.test.decision;
    if (decision === null || !samePoint(decision, node.test.handoff)) {
        complete(reading, frame, node.test.handoff);
    }
    decide(reading, frame, decision);
    if (other === null && decision !== null) {
        const event = eventAt(reading.body, decision);
        const branch: borrow<Outcome | null> = outcomesAt(event, frame.contextAt(event)).no;
        noLive = branch === null || !is<Impossible>(branch);
    }
    if (!reading.body.statement(node.yes).reachable || !noLive) {
        frame.statement(new Discard(test, false));
        if (reading.body.statement(node.yes).reachable) {
            writeStatement(reading, frame, node.yes);
        } else if (other !== null) {
            writeStatement(reading, frame, other);
        }
    } else {
        const first = frame.mark();
        const yes = inside(reading, frame, node.yes);
        const middle = frame.mark();
        const no = other === null ? null : inside(reading, frame, other);
        branch(frame, first, middle, new If(test, yes, no));
    }
    if (decision !== null) {
        complete(reading, frame, decision);
    }
}

function writeChoose(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Choose<Use>): void {
    const constants = constantChoice(node);
    if (constants && is<Read>(reading.body.expression(node.subject.expression).kind)) {
        const name = writeExpression(reading, frame, node.subject.expression, node.subject);
        if (name === null) {
            throw new Error("Missing switch subject");
        }
        const saved = node.subject.save;
        if (saved !== null) {
            frame.bind(saved, name);
        }
        complete(reading, frame, node.subject.observe);
        complete(reading, frame, node.subject.handoff);
        labelChain(reading, frame, id, name, 0);
        return;
    }
    const value = required(reading, frame, node.subject);
    complete(reading, frame, node.subject.handoff);
    if (constants) {
        labelChain(reading, frame, id, value, 0);
        return;
    }
    runtimeChain(reading, frame, node, 0);
}

function runtimeChain(reading: Reading, frame: mut<Frame>, node: Choose<Use>, at: uint32): void {
    if (at === rowCount(node.arms)) {
        if (node.miss !== null) {
            writeStatement(reading, frame, node.miss);
        }
        return;
    }
    const arm = rowAt(node.arms, at);
    const count = rowCount(arm.keys);
    let decision = arm.decision;
    let hit = truth(frame.link.tree, count === 0);
    if (count === 1 && decision === null) {
        const key = rowAt(arm.keys, 0);
        if (!reading.body.expression(key.expression).reachable) {
            return;
        }
        decision = key.decision;
        hit = required(reading, frame, key);
    } else if (count !== 0) {
        hit = frame.temporary(hit, false);
        writeKeys(reading, frame, arm.keys, 0, hit);
    }
    decide(reading, frame, decision);
    const guard: borrow<Use | null> = arm.guard;
    let accept = hit;
    if (guard !== null && reading.body.expression(guard.expression).reachable) {
        hit = frame.temporary(hit, false);
        const no = truth(frame.link.tree, false);
        accept = frame.temporary(no, false);
        frame.begin();
        const value = required(reading, frame, guard);
        frame.statement(new Assign(accept, value));
        decide(reading, frame, guard.decision);
        const test = frame.end();
        frame.statement(new If(hit, test, null));
    }
    const yes = inside(reading, frame, arm.body);
    frame.begin();
    runtimeChain(reading, frame, node, at + 1);
    const no = frame.end();
    frame.statement(new If(accept, yes, no.count === 0 ? null : no));
    if (guard !== null && guard.decision !== null) {
        frame.begin();
        complete(reading, frame, guard.decision);
        const join = frame.end();
        if (join.count !== 0) {
            frame.statement(new If(hit, join, null));
        }
    }
    if (decision !== null) {
        complete(reading, frame, decision);
    }
}

function writeLoop(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Loop<Use>): void {
    const initial = node.initial;
    if (initial !== null) {
        const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(initial).kind;
        const local = is<Declare<Use>>(kind) && rowAt(frame.storage, kind.binding.position).field === null;
        if (local) {
            if (frame.body.canSuspend && is<Declare<Use>>(kind)) {
                reserveHome(frame, kind.binding);
            }
            freshPrefix(frame);
        }
        writeStatement(reading, frame, initial);
        if (!local) {
            freshPrefix(frame);
        }
    } else {
        freshPrefix(frame);
    }
    const before = frame.mark();
    frame.begin();
    openLoop(frame, id);
    const step = node.step;
    const test: borrow<Use | null> = node.test;
    const post = node.testAfterBody;
    if (step === null && !post) {
        frame.begin();
        if (test !== null) {
            testLoop(reading, frame, test, node.exhausted);
        }
        freshPrefix(frame);
        writeStatement(reading, frame, node.body);
        complete(reading, frame, node.onContinue);
        const body = frame.end();
        frame.statement(new While(null, body));
    } else {
        const start = frame.body.canSuspend ? atEntry(frame) : truth(frame.link.tree, true);
        const first = frame.temporary(start, false);
        frame.begin();
        const again = unary(frame.link.tree, operatorNot, first);
        frame.begin();
        complete(reading, frame, node.onContinue);
        if (step !== null) {
            writeStatement(reading, frame, step);
        }
        if (post && test !== null) {
            testLoop(reading, frame, test, node.exhausted);
        }
        const next = frame.end();
        frame.statement(new If(again, next, null));
        const clear = truth(frame.link.tree, false);
        frame.statement(new Assign(first, clear));
        if (!post && test !== null) {
            testLoop(reading, frame, test, node.exhausted);
        }
        writeStatement(reading, frame, node.body);
        const body = frame.end();
        frame.statement(new While(null, body));
    }
    finishLoop(frame);
    const code = frame.end();
    childBlock(frame, before, code);
    if (test !== null && test.decision !== null) {
        complete(reading, frame, test.decision);
    }
    complete(reading, frame, node.onBreak);
}

function writeTraversal(
    reading: Reading,
    frame: mut<Frame>,
    id: StatementRef,
    node: Traversal<Use, Suspension, ItemDelivery>,
): void {
    const saved = node.source.save;
    if (is<Producer>(node.protocol) && saved !== null) {
        reserveHome(frame, saved);
    }
    const source = required(reading, frame, node.source);
    const before = frame.mark();
    frame.begin();
    openLoop(frame, id);
    request(reading, frame, node, source);
    finishLoop(frame);
    const code = frame.end();
    childBlock(frame, before, code);
    complete(reading, frame, node.onBreak);
}

// Mojo 1.3 can crash lowering a return through a throwing finally.
// End a terminal scalar suite locally and deliver its result beyond finally.
function returnSlot(reading: Reading, frame: mut<Frame>, id: StatementRef, body: StatementRef): ReturnSlot | null {
    const result = reading.body.signature.result;
    if (!is<Ordinary>(reading.body.form) || !result.mode.owned() || !scalar(reading.program.types.kind(result.type))) {
        return null;
    }
    const suite: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(body).kind;
    if (!is<Sequence>(suite) || rowCount(suite.children) === 0) {
        return null;
    }
    const count = rowCount(suite.children);
    const statement = reading.body.statement(rowAt(suite.children, count - 1));
    const last: borrow<StatementKind<Use, Suspension, ItemDelivery>> = statement.kind;
    if (!statement.reachable || !is<ReturnValue<Use>>(last)) {
        return null;
    }
    const operand: borrow<Use | null> = last.value;
    if (
        operand === null ||
        reading.program.types.kind(reading.body.expression(operand.expression).type).same(kindNever)
    ) {
        return null;
    }
    const name = frame.link.tree.bindings.add(new Binding(null));
    const type = valueType(frame.link, result.type);
    frame.statement(new Variable(name, type, null));
    return new ReturnSlot(reference(frame.link.tree, name), count === 1 ? null : id);
}

function writeProtected(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Protected): void {
    const choice = node.handler;
    const finalizer = node.finalizer;
    const catches = choice !== null && reading.body.statement(choice.body).reachable;
    const finishes = finalizer !== null && reading.body.statement(finalizer).reachable;
    if (!catches && !finishes) {
        writeStatement(reading, frame, node.body);
        complete(reading, frame, node.after);
        return;
    }
    if (reading.body.canSuspend || (finishes && finalizer !== null && holdsResult(reading, frame, finalizer))) {
        protectedStep(reading, frame, id, node);
        complete(reading, frame, node.after);
        return;
    }
    const native = finalizer !== null && finishes ? nativeSelector(reading, frame, id, finalizer) : null;
    if (native !== null) {
        appendRow(frame.nativeRoutes, native);
    }
    const outer = frame.pendingReturn;
    const slot = finishes && !catches ? returnSlot(reading, frame, id, node.body) : null;
    frame.pendingReturn = slot ?? outer;
    let code: Block;
    if (slot !== null && slot.boundary !== null) {
        frame.begin();
        openLoop(frame, id);
        const body = inside(reading, frame, node.body);
        frame.statement(new While(null, body));
        finishLoop(frame);
        code = frame.end();
    } else {
        code = inside(reading, frame, node.body);
    }
    frame.pendingReturn = outer;
    let handler: Handler | null = null;
    if (choice !== null && catches) {
        const error = choice.error;
        const name = error === null ? null : frame.name(error);
        const body = inside(reading, frame, choice.body);
        handler = new Handler(name, body);
    }
    const final = finalizer !== null && finishes ? inside(reading, frame, finalizer) : null;
    if (native !== null) {
        popRow(frame.nativeRoutes);
    }
    frame.statement(new Protect(code, handler, final));
    if (slot !== null) {
        returnScalar(frame, slot.value);
    }
    complete(reading, frame, node.after);
}

function writeReturnValue(reading: Reading, frame: mut<Frame>, id: StatementRef, node: ReturnValue<Use>): void {
    const result: borrow<Use | null> = node.value;
    let value: ExpressionId | null = null;
    if (result !== null) {
        const kind = reading.program.types.kind(reading.body.expression(result.expression).type);
        if (kind.same(kindNever) || kind.same(kindVoid)) {
            const returned = writeUse(reading, frame, result);
            if (returned !== null) {
                frame.statement(new Discard(returned, true));
            }
            if (kind.same(kindNever)) {
                return;
            }
        } else {
            const observed = writeUse(reading, frame, result);
            if (observed === null) {
                return;
            }
            const output = reading.body.signature.result;
            const source = deliveredType(reading, result);
            const given = is<Ordinary>(reading.body.form)
                ? unionInput(frame, source, output.type, output.mode.owned(), observed)
                : observed;
            const held = heldAs(frame.link, output.type, output.mode);
            value = holding(frame.link, given, held);
        }
    }
    if (!leaving(reading, frame, node.leave, node.install, value)) {
        if (needsFrame(reading.body)) {
            finishStep(frame, value);
        } else {
            frame.statement(new Return(value));
        }
    }
}

function writeThrowValue(reading: Reading, frame: mut<Frame>, id: StatementRef, node: ThrowValue<Use>): void {
    const failure = required(reading, frame, node.error);
    if (!leaving(reading, frame, node.leave, null, failure)) {
        frame.statement(new Raise(failure));
    }
}

function writeBreakLoop(reading: Reading, frame: mut<Frame>, id: StatementRef, node: BreakLoop): void {
    if (!leaving(reading, frame, node.leave, null, null)) {
        loopJump(frame, node.loop, false);
    }
}

function writeContinueLoop(reading: Reading, frame: mut<Frame>, id: StatementRef, node: ContinueLoop): void {
    if (!leaving(reading, frame, node.leave, null, null)) {
        loopJump(frame, node.loop, true);
    }
}

function writeCloseBody(reading: Reading, frame: mut<Frame>, id: StatementRef, node: CloseBody): void {
    if (!leaving(reading, frame, node.leave, null, null)) {
        if (needsFrame(reading.body)) {
            finishStep(frame, null);
        } else {
            frame.statement(new Return(null));
        }
    }
}

function writeOffer(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Offer<Use, Suspension>): void {
    const item = required(reading, frame, node.value);
    complete(reading, frame, node.transfer);
    offer(reading, frame, node.waiting, item);
}

function inside(reading: Reading, frame: mut<Frame>, id: StatementRef): Block {
    frame.begin();
    writeStatement(reading, frame, id);
    return frame.end();
}
function testLoop(reading: Reading, frame: mut<Frame>, test: Use, exhausted: Point | null): void {
    if (!reading.body.expression(test.expression).reachable) {
        return;
    }
    const value = required(reading, frame, test);
    if (exhausted === null) {
        throw new Error("Missing exit for a tested loop");
    }
    decide(reading, frame, test.decision);
    const stop = unary(frame.link.tree, operatorNot, value);
    const event = eventAt(reading.body, exhausted);
    frame.begin();
    if (event.reachable) {
        const exit: borrow<Outcome | null> = outcomesAt(event, frame.contextAt(event)).left;
        if (exit !== null) {
            handled(reading, frame, event, signalLeft, disposition(exit));
            follow(reading, frame, exit);
        }
        if (exit === null || !is<Path>(exit)) {
            frame.statement(jumpBreak);
        }
    } else {
        frame.statement(jumpBreak);
    }
    const leave = frame.end();
    frame.statement(new If(stop, leave, null));
}

function constantChoice(node: Choose<Use>): boolean {
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        if (arm.guard !== null || (arm.constants === null && rowCount(arm.keys) !== 0)) {
            return false;
        }
    }
    return true;
}

function labelChain(reading: Reading, frame: mut<Frame>, id: StatementRef, subject: ExpressionId, at: uint32): void {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(id).kind;
    if (!is<Choose<Use>>(node)) {
        throw new Error("Expected the selected constant switch");
    }
    if (at === rowCount(node.arms)) {
        const miss = node.miss;
        if (miss !== null) {
            writeStatement(reading, frame, miss);
        }
        return;
    }
    const arm = rowAt(node.arms, at);
    const labels: borrow<List<ConstantId> | null> = arm.constants;
    if (labels === null) {
        writeStatement(reading, frame, arm.body);
        return;
    }
    frame.emission.labels(reading.body, reading.cleanup, id, at);
    const first = constantOperand(frame.link, reading.program, rowAt(labels, 0));
    let test = binary(frame.link.tree, operatorEqual, subject, first);
    for (let i: uint32 = 1; i < rowCount(labels); i += 1) {
        const key = constantOperand(frame.link, reading.program, rowAt(labels, i));
        const same = binary(frame.link.tree, operatorEqual, subject, key);
        test = binary(frame.link.tree, operatorOr, test, same);
    }
    const yes = inside(reading, frame, arm.body);
    frame.begin();
    labelChain(reading, frame, id, subject, at + 1);
    const no = frame.end();
    frame.statement(new If(test, yes, no.count === 0 ? null : no));
}

function caughtStep(reading: Reading, frame: mut<Frame>, body: StatementRef, choice: CatchSuite | null): Block {
    const code = inside(reading, frame, body);
    if (choice === null || !reading.body.statement(choice.body).reachable) {
        return code;
    }
    const error = choice.error;
    const name = error === null ? null : frame.name(error);
    const before = frame.mark();
    const handler = inside(reading, frame, choice.body);
    const after = frame.mark();
    frame.begin();
    if (before === after) {
        frame.statement(new Protect(code, new Handler(name, handler), null));
        return frame.end();
    }
    const resumes = returning(frame, before, after);
    const handling = frame.temporary(resumes, false);
    const protecting = unary(frame.link.tree, operatorNot, handling);
    frame.begin();
    if (error !== null && name !== null) {
        const caught = reference(frame.link.tree, name);
        const failure = take(frame.link.tree, caught);
        save(reading, frame, error, failure);
    }
    const yes = truth(frame.link.tree, true);
    frame.statement(new Assign(handling, yes));
    const caught = frame.end();
    frame.begin();
    frame.statement(new Protect(code, new Handler(name, caught), null));
    const attempt = frame.end();
    frame.statement(new If(protecting, attempt, null));
    frame.statement(new If(handling, handler, null));
    return frame.end();
}

function finalStep(reading: Reading, frame: mut<Frame>, id: StatementRef, route: FinalRoute): Block {
    const sequence: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(id).kind;
    if (!is<Sequence>(sequence)) {
        throw new Error("Missing finalizer sequence");
    }
    const enter = eventAt(reading.body, sequence.enter);
    const exit = eventAt(reading.body, sequence.fallthrough);
    const selector = route.selector;
    if (!reading.body.canSuspend) {
        frame.begin();
        appendRow(frame.nativeRoutes, route);
        writeStatement(reading, frame, id);
        popRow(frame.nativeRoutes);
        if (exit.resumesWaiting) {
            restoreSelected(reading, frame, enter, selector);
        }
        return frame.end();
    }
    const rows: borrow<Outcomes | List<Outcomes>> = enter.outcomes;
    const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
    const outer = frame.context;
    frame.begin();
    for (let i: uint32 = 0; i < count; i += 1) {
        const before = frame.mark();
        frame.context = new ActiveRow(sequence.enter, i);
        frame.begin();
        writeStatement(reading, frame, id);
        frame.context = outer;
        const after = frame.mark();
        if (before === after && count === 1) {
            const block = frame.end();
            frame.end();
            return block;
        }
        if (exit.resumesWaiting) {
            restore(reading, frame, sequence.enter, i);
        }
        const action = frame.end();
        const index = integer(frame.link.tree, i + 1);
        const selected = binary(frame.link.tree, operatorEqual, selector, index);
        let execute = selected;
        if (before !== after) {
            const resumes = returning(frame, before, after);
            execute = binary(frame.link.tree, operatorOr, selected, resumes);
        }
        frame.statement(new If(execute, action, null));
    }
    return frame.end();
}

function protectedStep(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Protected): void {
    const before = frame.mark();
    const finalizer = node.finalizer;
    frame.begin();
    if (finalizer === null || !reading.body.statement(finalizer).reachable) {
        const code = caughtStep(reading, frame, node.body, node.handler);
        frame.end();
        childBlock(frame, before, code);
        return;
    }
    const suite: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(finalizer).kind;
    if (!is<Sequence>(suite)) {
        throw new Error("Expected a finalizer sequence");
    }
    const enter = eventAt(reading.body, suite.enter);
    const exit = eventAt(reading.body, suite.fallthrough);
    const tag = frame.link.tree.bindings.add(new Binding(null));
    const selected = reference(frame.link.tree, tag);
    const route = new FinalRoute(finalizer, id, selected);
    if (!reading.body.canSuspend || !is<Outcomes>(enter.outcomes)) {
        reserveWaiting(frame, enter);
    }
    const action = finalStep(reading, frame, finalizer, route);
    const last = frame.mark();
    if (reading.body.canSuspend && before === last && is<Outcomes>(enter.outcomes)) {
        const code = caughtStep(reading, frame, node.body, node.handler);
        frame.begin();
        const ready = atEntry(frame);
        frame.statement(new If(ready, action, null));
        const final = frame.end();
        frame.statement(new Protect(code, null, final));
    } else {
        const zero = integer(frame.link.tree, 0);
        frame.statement(new Inferred(tag, zero, false));
        const outer = frame.route;
        frame.route = route;
        frame.begin();
        openLoop(frame, id);
        const code = caughtStep(reading, frame, node.body, node.handler);
        frame.statement(new While(null, code));
        finishLoop(frame);
        frame.route = outer;
        const guarded = frame.end();
        if (before !== last) {
            const resuming = returning(frame, before, last);
            const start = unary(frame.link.tree, operatorNot, resuming);
            frame.statement(new If(start, guarded, null));
        } else {
            for (let i: uint32 = 0; i < guarded.count; i += 1) {
                const part = frame.link.tree.statement(guarded, i);
                frame.statement(part);
            }
        }
        for (let i: uint32 = 0; i < action.count; i += 1) {
            const part = frame.link.tree.statement(action, i);
            frame.statement(part);
        }
    }
    const step = frame.end();
    childBlock(frame, before, step);
    const answers: borrow<Outcomes | List<Outcomes>> = exit.outcomes;
    if (
        !exit.reachable ||
        (!exit.resumesWaiting && is<Outcomes>(answers) && answers.left === null && answers.completed === null)
    ) {
        const binding = frame.link.runtime(runtimeUnreached);
        const callee = reference(frame.link.tree, binding);
        const stop = invoke0(frame.link.tree, callee);
        frame.statement(new Discard(stop, true));
    }
}
