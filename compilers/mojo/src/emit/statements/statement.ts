import { returnScalar, follow, complete, openLoop, finishLoop, crossesHandler, finishExits } from "./exits.js";
import { sameNode, samePoint, type StatementRef } from "@core/bodies/structure";
import { decide, handled, disposition } from "../frame/signals.js";
import { signalLeft, signalCompleted, Ordinary, Task, ConstructorBody } from "@program/targets/control/bodies";
import {
    holdsResult,
    reserveWaiting,
    restoreSelected,
    restore,
    finishWaiting,
    nativeSelector,
    alwaysLeaves,
    waitsFor,
} from "../values/guard.js";
import { kindVoid, kindNever } from "@types/domains/domains";
import { runtimeFailure } from "../../runtime/catalog.js";
import { take, reference, integer, binary, truth, negated, method0, type ExpressionId } from "../frame/expression.js";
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
    type Context,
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
    type Event,
} from "@program/targets/control/events";
import { readInput, deliveredType, reserveHome, settle } from "../expressions/places.js";
import {
    Inferred,
    Assign,
    Evaluate as Discard,
    If,
    While,
    Variable,
    Handler,
    Protect,
    type Statement,
    jumpBreak,
    Match,
    MatchCase,
} from "../../tree/statement.js";
import { ActiveRow, FinalRoute, type Frame, CatchBoundary, ReturnSlot } from "../frame/frame.js";
import {
    advanceStep,
    branch,
    childBlock,
    returning,
    atEntry,
    freshPrefix,
    finishStep,
    offer,
    resumed,
} from "../suspension/resume.js";
import { typedInput } from "../values/union.js";
import { Binding } from "../../tree/binding.js";
import { lexicalEnds, beginIntervals, endIntervals } from "../cleanup/ordered.js";
import { enterCleanup, enterScope } from "../cleanup/entries.js";
import { Literal, Read } from "@core/bodies/expressions";
import { writeKeys, writeExpression, required, writeUse } from "../expressions/expression.js";
import { Error, type borrow, is, type uint32, type mut, move } from "@platform/core";
import { outcomesAt, eventAt } from "../frame/events.js";
import { operatorOr, operatorEqual } from "../../tree/operator.js";
import type { ConstantId } from "@core/storage/constant";
import { type List, rowAt, rowCount, appendRow, popRow } from "@platform/list";
import type { Reading } from "../frame/source.js";
import { needsFrame } from "../../selection/frames.js";
import { Block } from "../../tree/block.js";
import { request } from "./iteration.js";
import { writeDestructure, writePatternCheck, writeStore, writeUpdate, writeSplit } from "./updates.js";
import {
    testLoop,
    returnSlot,
    writeReturnValue,
    writeThrowValue,
    writeBreakLoop,
    writeContinueLoop,
    writeCloseBody,
} from "./leaving.js";
import {
    constantChoice,
    discard,
    LabelSubject,
    labelTest,
    lastDecision,
    namesNull,
    settled,
    nativeMatch,
    storedArms,
} from "./choices.js";
import { IdList } from "@base/identity/list";
import { movedOut, still } from "../slots/moved.js";
import { splitRecords } from "../slots/split.js";
import { declareArrow } from "./arrows.js";
import { guardTest } from "../frame/bindings.js";
import type { Order } from "../../selection/order.js";
import { absent } from "../../tree/literal.js";
import { intrinsicOptional, intrinsicInt } from "../../tree/intrinsic.js";
import { constantOperand } from "../values/constant.js";
import { signals } from "../frame/ends.js";

export function writeStatement(reading: Reading, frame: mut<Frame>, id: StatementRef): void {
    if (!reading.body.statement(id).reachable) {
        return;
    }
    splitRecords(reading, frame, id);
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
            enterCleanup(reading, frame, edge.transfer, null, null);
        } else {
            follow(reading, frame, edge);
        }
        if (
            root &&
            needsFrame(reading.body) &&
            edge !== null &&
            (is<ContinueHere>(edge) || (is<Path>(edge) && is<Normal>(edge.transfer.pending.reason)))
        ) {
            finishStep(frame, null, false);
        }
    }
    if (intervals !== 0) {
        endIntervals(reading, frame, node.scope);
        frame.terminal = null;
    }
    if (root && answers(reading) && frame.passes()) {
        frame.unreached();
    }
}

// Whether the native function has a result, so that Mojo asks for a return on every way.
function answers(reading: Reading): boolean {
    const form = reading.body.form;
    if (needsFrame(reading.body) || is<Task>(form)) {
        return true;
    }
    return is<Ordinary>(form) && !reading.program.types.kind(reading.body.signature.result.type).same(kindVoid);
}

function writeEvaluate(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Evaluate<Use>): void {
    const value = writeUse(reading, frame, node.value);
    const saved = node.value.save;
    // A literal has no effect, so it is no statement.
    const literal = is<Literal>(reading.body.expression(node.value.expression).kind);
    if (value !== null && !literal && (saved === null || rowAt(frame.storage, saved.position).type === null)) {
        frame.statement(new Discard(value, false));
    }
    complete(reading, frame, node.value.handoff);
    const type = reading.body.expression(node.value.expression).type;
    if (reading.program.types.kind(type).same(kindNever) && frame.passes()) {
        // The Mojo type of a native function or of an awaited result does not say that it never returns.
        frame.unreached();
    }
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
        const arrow = frame.arrow(node.binding);
        if (arrow !== null) {
            declareArrow(reading, frame, node, initial, arrow);
            if (!samePoint(initial.handoff, node.complete)) {
                complete(reading, frame, initial.handoff);
            }
            complete(reading, frame, node.complete);
            return;
        }
        const value = writeUse(reading, frame, initial);
        if (value === null) {
            return;
        }
        const input = deliveredType(reading, initial);
        const target = reading.body.binding(node.binding);
        const loan = !target.mode.owned() && !target.mode.mutable();
        const operand = loan ? readInput(reading, frame, initial, value) : value;
        const given = typedInput(frame, input, target.type, target.mode.owned(), operand);
        settle(reading, frame, node.binding, given);
        if (!samePoint(initial.handoff, node.complete)) {
            complete(reading, frame, initial.handoff);
        }
    }
    complete(reading, frame, node.complete);
}

function writeBranch(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Branch<Use>): void {
    let test = required(reading, frame, node.test);
    const other = node.no;
    let noLive = other === null || reading.body.statement(other).reachable;
    const decision = node.test.decision;
    if (decision === null || !samePoint(decision, node.test.handoff)) {
        const start = frame.written();
        complete(reading, frame, node.test.handoff);
        test = frame.answered(start, test);
    }
    decide(reading, frame, decision);
    if (other === null && decision !== null) {
        const event = eventAt(reading.body, decision);
        const branch: borrow<Outcome | null> = outcomesAt(event, frame.contextAt(event)).no;
        noLive = branch === null || !is<Impossible>(branch);
    }
    if (!reading.body.statement(node.yes).reachable || !noLive) {
        discard(frame, test);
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
    const type = deliveredType(reading, node.subject);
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
        if (nativeMatch(reading, frame, node, type)) {
            return writeMatch(reading, frame, id, node, name);
        }
        const subject = new LabelSubject(type, name, false);
        labelChain(reading, frame, id, subject, 0);
        return;
    }
    const value = required(reading, frame, node.subject);
    complete(reading, frame, node.subject.handoff);
    if (constants) {
        const subject = new LabelSubject(type, value, false);
        labelChain(reading, frame, id, subject, 0);
        return;
    }
    runtimeChain(reading, frame, node, new LabelSubject(type, value, false), 0);
}

function runtimeChain(reading: Reading, frame: mut<Frame>, node: Choose<Use>, subject: LabelSubject, at: uint32): void {
    if (at === rowCount(node.arms)) {
        if (node.miss !== null) {
            writeStatement(reading, frame, node.miss);
        }
        return;
    }
    const arm = rowAt(node.arms, at);
    const count = rowCount(arm.keys);
    let decision = arm.decision;
    if (count === 0 && arm.guard === null) {
        decide(reading, frame, decision);
        writeStatement(reading, frame, arm.body);
        if (decision !== null) {
            complete(reading, frame, decision);
        }
        return;
    }
    let hit = truth(frame.link.tree, count === 0);
    if (count === 1 && decision === null) {
        const key = rowAt(arm.keys, 0);
        if (!reading.body.expression(key.expression).reachable) {
            return;
        }
        decision = key.decision;
        const labels: borrow<List<ConstantId> | null> = arm.constants;
        hit =
            labels !== null && storedArms(reading, frame, subject)
                ? labelTest(reading, frame, subject, labels)
                : required(reading, frame, key);
    } else if (count !== 0) {
        hit = writeKeys(reading, frame, arm.keys, 0, null);
    }
    decide(reading, frame, decision);
    const guard: borrow<Use | null> = arm.guard;
    const known = guard === null ? settled(reading, frame, decision) : null;
    if (known !== null) {
        discard(frame, hit);
        if (known) {
            writeStatement(reading, frame, arm.body);
        }
        if (decision !== null) {
            complete(reading, frame, decision);
        }
        if (!known) {
            runtimeChain(reading, frame, node, subject, at + 1);
        }
        return;
    }
    let accept = hit;
    if (guard !== null && reading.body.expression(guard.expression).reachable) {
        const waits = frame.body.canSuspend;
        hit = waits ? frame.choice(hit) : frame.temporary(hit, false);
        const no = truth(frame.link.tree, false);
        accept = waits ? frame.choice(no) : frame.temporary(no, false);
        const start = frame.mark();
        frame.begin();
        const value = required(reading, frame, guard);
        frame.statement(new Assign(accept, value));
        decide(reading, frame, guard.decision);
        const test = frame.end();
        const end = frame.mark();
        resumed(frame, start, end, new If(hit, test, null));
    }
    const first = frame.mark();
    const yes = inside(reading, frame, arm.body);
    const middle = frame.mark();
    frame.begin();
    runtimeChain(reading, frame, node, subject, at + 1);
    const no = frame.end();
    branch(frame, first, middle, new If(accept, yes, no));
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

function continued(frame: Frame, loop: StatementRef): boolean {
    const order: borrow<Order | null> = frame.order;
    return order === null || order.continued(loop);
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
    const test: borrow<Use | null> = node.test;
    if (test !== null && test.decision !== null) {
        guardTest(frame.link, reading.body, test.decision, frame.storage);
    }
    const before = frame.mark();
    frame.begin();
    openLoop(frame, id);
    const step = node.step;
    const post = node.testAfterBody;
    // A continue has to come to the step and to a later test, and so has a body that waits.
    const again = frame.body.canSuspend || continued(frame, id);
    if ((step === null && !post) || !again) {
        frame.begin();
        const native = !frame.body.canSuspend;
        const condition = test === null || post ? null : testLoop(reading, frame, test, node.exhausted, native);
        freshPrefix(frame);
        writeStatement(reading, frame, node.body);
        complete(reading, frame, node.onContinue);
        if (step !== null) {
            writeStatement(reading, frame, step);
        }
        if (post && test !== null) {
            testLoop(reading, frame, test, node.exhausted, false);
        }
        const body = frame.end();
        frame.statement(new While(condition, body));
    } else {
        const start = frame.body.canSuspend ? atEntry(frame) : truth(frame.link.tree, true);
        const first = frame.temporary(start, false);
        frame.begin();
        const advance = frame.mark();
        frame.begin();
        complete(reading, frame, node.onContinue);
        if (step !== null) {
            writeStatement(reading, frame, step);
        }
        if (post && test !== null) {
            testLoop(reading, frame, test, node.exhausted, false);
        }
        const next = frame.end();
        advanceStep(frame, advance, first, next);
        if (!post && test !== null) {
            testLoop(reading, frame, test, node.exhausted, false);
            freshPrefix(frame);
        }
        writeStatement(reading, frame, node.body);
        const body = frame.end();
        frame.statement(new While(null, body));
    }
    finishLoop(frame);
    const code = frame.end();
    childBlock(frame, before, code);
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
    const boundary = choice !== null && catches ? catchBoundary(reading, frame, id, node.body, choice.body) : null;
    if (boundary === null) {
        writeTry(reading, frame, id, node);
        complete(reading, frame, node.after);
        return;
    }
    appendRow(frame.catching, move(boundary));
    openLoop(frame, id);
    frame.begin();
    writeTry(reading, frame, id, node);
    if (frame.passes()) {
        frame.statement(jumpBreak);
    }
    const round = frame.end();
    frame.statement(new While(null, round));
    finishLoop(frame);
    const after = eventAt(reading.body, node.after).reachable;
    const finished = popRow(frame.catching);
    finishExits(reading, frame, finished, !after);
    complete(reading, frame, node.after);
}

// try, except and finally of Mojo for a body without a wait.
function writeTry(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Protected): void {
    const choice = node.handler;
    const finalizer = node.finalizer;
    const catches = choice !== null && reading.body.statement(choice.body).reachable;
    const finishes = finalizer !== null && reading.body.statement(finalizer).reachable;
    const replaces = finishes && finalizer !== null && alwaysLeaves(reading, finalizer);
    const native = finalizer !== null && finishes ? nativeSelector(reading, frame, id, finalizer) : null;
    if (native !== null) {
        appendRow(frame.nativeRoutes, native);
    }
    const outer = frame.pendingReturn;
    let slot = finishes && !catches && !replaces ? returnSlot(reading, frame, id, node.body) : null;
    if (replaces && finalizer !== null && waitsFor(reading, finalizer, true)) {
        slot = new ReturnSlot(null, id);
    }
    frame.pendingReturn = slot ?? outer;
    const loops = slot !== null && slot.boundary !== null;
    if (loops) {
        frame.begin();
        openLoop(frame, id);
    }
    let boundary: uint32 = 0;
    if (catches) {
        boundary = rowCount(frame.catching);
    }
    const loud = frame.loud;
    let code = inside(reading, frame, node.body);
    // Mojo refuses a handler around a body that cannot raise.
    const silent = frame.loud === loud;
    // The handler itself stands outside of its own boundary.
    const own = boundary !== 0 && rowAt(frame.catching, boundary - 1).loop.position === id.position;
    let suspended: CatchBoundary | null = null;
    if (own) {
        suspended = popRow(frame.catching);
    }
    if (choice !== null && catches) {
        const error = choice.error;
        const name = error === null ? null : frame.name(error);
        const body = inside(reading, frame, choice.body);
        if (!silent) {
            const handler = new Handler(name, body);
            frame.begin();
            frame.statement(new Protect(code, handler, null));
            code = frame.end();
        }
    }
    if (suspended !== null) {
        appendRow(frame.catching, move(suspended));
    }
    frame.pendingReturn = outer;
    if (loops) {
        frame.begin();
        frame.include(code);
        if (frame.passes()) {
            frame.statement(jumpBreak);
        }
        const round = frame.end();
        frame.statement(new While(null, round));
        finishLoop(frame);
        code = frame.end();
    }
    if (finalizer === null || !finishes) {
        frame.include(code);
        return;
    }
    const final = inside(reading, frame, finalizer);
    if (native !== null) {
        popRow(frame.nativeRoutes);
    }
    let handler: Handler | null = null;
    if (replaces && waitsFor(reading, finalizer, false)) {
        const nothing = new IdList<Statement>();
        handler = new Handler(null, frame.link.tree.block(nothing));
    }
    const plain = handler === null && (final.count === 0 || (silent && oneWay(reading, finalizer, slot)));
    if (plain) {
        frame.include(code);
        frame.include(final);
    } else {
        frame.statement(new Protect(code, handler, final));
    }
    const value = slot === null ? null : slot.value;
    if (value !== null) {
        const result = movedOut(frame.link, reading.body.signature.result.type, value);
        returnScalar(frame, result);
    }
}

// The loop around a `try` whose exits still have failing releases of outer scopes to run.
// Whether every way out of the body that comes to the finalizer goes on behind it.
function oneWay(reading: Reading, finalizer: StatementRef, slot: ReturnSlot | null): boolean {
    const suite: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(finalizer).kind;
    if (!is<Sequence>(suite)) {
        return false;
    }
    const enter = eventAt(reading.body, suite.enter);
    const rows: borrow<Outcomes | List<Outcomes>> = enter.outcomes;
    if (!is<Outcomes>(rows) && rowCount(rows) !== 1) {
        return false;
    }
    const context: borrow<Context> = enter.at(0).context;
    if (rowCount(context.waiting) === 0) {
        return false;
    }
    const reason = rowAt(context.waiting, 0).pending.reason;
    return is<Normal>(reason) || (slot !== null && slot.value !== null && is<ReturnResult>(reason));
}

function catchBoundary(
    reading: Reading,
    frame: mut<Frame>,
    id: StatementRef,
    body: StatementRef,
    handler: StatementRef,
): CatchBoundary | null {
    const inside: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(body).kind;
    const after: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(handler).kind;
    if (!is<Sequence>(inside) || !is<Sequence>(after)) {
        return null;
    }
    const inner = inside.scope.position;
    if (!crossesHandler(reading, inner, after.scope.position)) {
        return null;
    }
    const zero = integer(frame.link.tree, 0);
    const selector = frame.temporary(zero, false);
    return new CatchBoundary(id, inner, selector);
}

function writeOffer(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Offer<Use, Suspension>): void {
    const value = required(reading, frame, node.value);
    const target = reading.program.types.argument(reading.body.signature.result.type, 0);
    const start = frame.written();
    const given = typedInput(frame, deliveredType(reading, node.value), target, true, value);
    complete(reading, frame, node.transfer);
    const named = frame.answered(start, given);
    const moves = !named.same(given) && !still(reading.program, target);
    const item = moves ? take(frame.link.tree, named) : named;
    offer(reading, frame, node.waiting, item);
}

function inside(reading: Reading, frame: mut<Frame>, id: StatementRef): Block {
    frame.begin();
    writeStatement(reading, frame, id);
    return frame.end();
}

function writeMatch(
    reading: Reading,
    frame: mut<Frame>,
    id: StatementRef,
    node: Choose<Use>,
    subject: ExpressionId,
): void {
    let cases = new IdList<MatchCase>();
    let rest: StatementRef | null = node.miss;
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        const labels: borrow<List<ConstantId> | null> = arm.constants;
        if (labels === null) {
            rest = arm.body;
            break;
        }
        frame.emission.labels(reading.body, reading.cleanup, id, i);
        const key = constantOperand(frame.link, reading.program, rowAt(labels, 0));
        const body = inside(reading, frame, arm.body);
        cases.append(frame.link.tree.cases.add(new MatchCase(key, body)));
    }
    frame.begin();
    if (rest !== null) {
        writeStatement(reading, frame, rest);
    }
    const otherwise = frame.end();
    const run = frame.link.tree.cases.run(cases);
    frame.statement(new Match(subject, run, otherwise));
}

function labelChain(reading: Reading, frame: mut<Frame>, id: StatementRef, subject: LabelSubject, at: uint32): void {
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
    const known = settled(reading, frame, lastDecision(arm));
    if (known !== null) {
        if (known) {
            return writeStatement(reading, frame, arm.body);
        }
        return labelChain(reading, frame, id, subject, at + 1);
    }
    const test = labelTest(reading, frame, subject, labels);
    const first = frame.mark();
    const yes = inside(reading, frame, arm.body);
    const middle = frame.mark();
    const present = subject.present || namesNull(reading, labels);
    frame.begin();
    labelChain(reading, frame, id, new LabelSubject(subject.type, subject.value, present), at + 1);
    const no = frame.end();
    branch(frame, first, middle, new If(test, yes, no));
}

function caughtStep(reading: Reading, frame: mut<Frame>, body: StatementRef, choice: CatchSuite | null): Block {
    const code = inside(reading, frame, body);
    if (choice === null || !reading.body.statement(choice.body).reachable) {
        return code;
    }
    const error = choice.error;
    // A handler that waits stands behind the protected body, so the error goes there through a place of its own.
    const pending = frame.link.tree.bindings.add(new Binding(null));
    const before = frame.mark();
    frame.begin();
    const start = frame.written();
    if (error !== null) {
        const place = reference(frame.link.tree, pending);
        const failure = method0(frame.link.tree, place, "take");
        const home = rowAt(frame.storage, error.position);
        const type = home.type;
        if (type === null || home.field !== null || frame.kept(error)) {
            settle(reading, frame, error, failure);
        } else {
            // No statement outside of the handler reads the error, so its name stands in the handler.
            const name = frame.name(error);
            frame.statement(new Variable(name, type, failure));
        }
    }
    const receiving = frame.written() - start;
    writeStatement(reading, frame, choice.body);
    const handler = frame.end();
    const after = frame.mark();
    frame.begin();
    if (before === after) {
        const name = error === null ? null : frame.name(error);
        const suite = new Block(handler.first + receiving, handler.count - receiving);
        frame.statement(new Protect(code, new Handler(name, suite), null));
        return frame.end();
    }
    const name = error === null ? null : frame.link.tree.bindings.add(new Binding("error"));
    if (error !== null) {
        const failure = frame.link.runtimeType(runtimeFailure);
        const form = frame.link.typeOf1(intrinsicOptional, failure);
        const none = frame.link.tree.addExpression(absent);
        frame.statement(new Variable(pending, form, none));
    }
    const resumes = returning(frame, before, after);
    const handling = frame.temporary(resumes, false);
    const protecting = negated(frame.link.tree, handling);
    frame.begin();
    if (error !== null && name !== null) {
        const caught = reference(frame.link.tree, name);
        const failure = take(frame.link.tree, caught);
        const place = reference(frame.link.tree, pending);
        frame.statement(new Assign(place, failure));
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

// Whether the way with which the finalizer is entered comes to its end.
function comes(exit: Event, entered: Outcomes): boolean {
    const rows: borrow<Outcomes | List<Outcomes>> = exit.outcomes;
    if (is<Outcomes>(rows) || rowCount(entered.context.waiting) === 0) {
        return true;
    }
    const entry = rowAt(entered.context.waiting, 0).entry;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        if (rowCount(row.context.waiting) !== 0 && rowAt(row.context.waiting, 0).entry === entry) {
            return true;
        }
    }
    return false;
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
        if (exit.reachable && enter.at(i).completed === null && !comes(exit, enter.at(i))) {
            continue;
        }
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
        const outer = frame.route;
        frame.route = route;
        frame.begin();
        openLoop(frame, id);
        const code = caughtStep(reading, frame, node.body, node.handler);
        frame.statement(new While(null, code));
        finishLoop(frame);
        frame.route = outer;
        const guarded = frame.end();
        // Mojo reports a first value that nothing reads.
        if (before === last && signals(frame.link, code, tag)) {
            const type = frame.link.plain(intrinsicInt);
            frame.statement(new Variable(tag, type, null));
        } else {
            const zero = integer(frame.link.tree, 0);
            frame.statement(new Inferred(tag, zero, false));
        }
        if (before !== last) {
            const resuming = returning(frame, before, last);
            const start = negated(frame.link.tree, resuming);
            frame.statement(new If(start, guarded, null));
        } else {
            frame.include(guarded);
        }
        frame.include(action);
    }
    const step = frame.end();
    childBlock(frame, before, step);
    const answers: borrow<Outcomes | List<Outcomes>> = exit.outcomes;
    if (
        !exit.reachable ||
        (!exit.resumesWaiting && is<Outcomes>(answers) && answers.left === null && answers.completed === null)
    ) {
        frame.unreached();
    }
}
