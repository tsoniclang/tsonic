import { UnionBase } from "../values/unions.js";
import { concat } from "../../platform/format.js";
import { attach } from "../frame/comments.js";
import { Evaluate } from "@core/bodies/statements";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Read } from "@core/bodies/expressions";
import {
    Producer,
    Sequence,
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
    Elements,
} from "@core/bodies/statements";
import type { Handler as CatchSuite, StatementKind, Protocol } from "@core/bodies/statements";
import { sameNode, samePoint } from "@core/bodies/structure";
import type { StatementRef } from "@core/bodies/structure";
import type { ConstantId } from "@core/storage/constant";
import { Error, is, move } from "@platform/core";
import type { borrow, uint32, mut } from "@platform/core";
import { rowAt, rowCount, appendRow, popRow, editRow } from "@platform/list";
import type { List } from "@platform/list";
import { signalLeft, signalCompleted, Task, ConstructorBody } from "@program/targets/control/bodies";
import { Impossible, Outcomes, ReturnResult, Path, Normal, ContinueHere } from "@program/targets/control/events";
import type { Outcome, ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import { kindList } from "@types/domains/domains";
import { follow, complete, enterCleanup, enterScope } from "../cleanup/entries.js";
import { lexicalEnds, beginIntervals, endIntervals } from "../cleanup/ordered.js";
import { returnScalar, openLoop, finishStep } from "../cleanup/route.js";
import { writeExpression, required } from "../expressions/expression.js";
import { pauses } from "../expressions/joins.js";
import { deliveredRead, readCarrier, deliveredType, reserveHome } from "../expressions/places.js";
import { guardTest } from "../frame/bindings.js";
import { signals } from "../frame/ends.js";
import { outcomesAt, eventAt } from "../frame/events.js";
import { reference, integer, binary, truth, negated, take } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import { ActiveRow, FinalRoute, CatchBoundary, ReturnSlot } from "../frame/frame.js";
import type { Frame } from "../frame/frame.js";
import { decide, handled, disposition } from "../frame/signals.js";
import type { Reading } from "../frame/source.js";
import { movedOut } from "../slots/moved.js";
import { splitRecords } from "../slots/split.js";
import {
    writeKeys,
    constantChoice,
    discard,
    LabelSubject,
    labelTest,
    lastDecision,
    namesNull,
    excludesNull,
    settled,
    nativeMatch,
    storedArms,
} from "./choices.js";
import { finishLoop, finishExits } from "./exits.js";
import { nextItem, exhaust, close, eachItem, producedItem } from "./iteration.js";
import {
    testLoop,
    returnSlot,
    writeReturnValue,
    writeThrowValue,
    writeBreakLoop,
    writeContinueLoop,
    writeCloseBody,
} from "./leaving.js";
import { answers, continued, catchBoundary, oneWay, receiveError, comes } from "./protected.js";
import { counted, localAdvance, writeCounter } from "./counted.js";
import { writeDeclare, writeEvaluate, writeOffer } from "./single.js";
import { writeDestructure, writePatternCheck, writeStore, writeUpdate, writeSplit } from "./updates.js";
import {
    advanceStep,
    branch,
    childBlock,
    returning,
    atEntry,
    freshPrefix,
    resumed,
    closingFrame,
} from "../suspension/resume.js";
import { constantOperand } from "../values/constant.js";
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
import { needsFrame } from "../../selection/frames.js";
import { Binding, temporary } from "../../tree/binding.js";
import { Block } from "../../tree/block.js";
import { intrinsicInt } from "../../tree/intrinsic.js";
import { operatorOr, operatorEqual } from "../../tree/operator.js";
import {
    Inferred,
    Raise,
    Assign,
    If,
    While,
    Variable,
    Handler,
    Protect,
    jumpBreak,
    Match,
    MatchCase,
    For,
} from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";

export function writeStatement(reading: Reading, frame: mut<Frame>, id: StatementRef): void {
    if (!reading.body.statement(id).reachable) {
        return;
    }
    const start = frame.written();
    splitRecords(reading, frame, id);
    writeStatementForm(reading, frame, id);
    const row = reading.body.statement(id);
    if (start < frame.written() && !is<Sequence>(row.kind)) {
        const first = frame.writtenId(start);
        const last = frame.writtenId(frame.written() - 1);
        attach(frame.link.tree.remarks, reading.program.comments(row.site), first, last);
    }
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
        const base = new UnionBase(type, name, readCarrier(reading, frame, node.subject));
        const subject = new LabelSubject(base, false);
        labelChain(reading, frame, id, subject, 0);
        return;
    }
    const value = required(reading, frame, node.subject);
    complete(reading, frame, node.subject.handoff);
    const base = new UnionBase(type, value, deliveredRead(reading, frame, node.subject));
    const subject = new LabelSubject(base, false);
    if (constants) {
        labelChain(reading, frame, id, subject, 0);
        return;
    }
    runtimeChain(reading, frame, node, subject, 0);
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
    const present = subject.present || excludesNull(reading, arm);
    runtimeChain(reading, frame, node, new LabelSubject(subject.base, present), at + 1);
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

// The last row is the native loop itself, before any exit dispatch or cleanup.
function loopLabel(frame: mut<Frame>, label: string | null): void {
    if (label !== null) {
        const loop = frame.writtenId(frame.written() - 1);
        frame.link.tree.remarks.add(loop, false, concat(label, ":"));
    }
}

function writeLoop(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Loop<Use>): void {
    const initial = node.initial;
    const again = frame.body.canSuspend || continued(frame, id);
    let declaration: Variable | null = null;
    if (initial !== null) {
        const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(initial).kind;
        const local = is<Declare<Use>>(kind) && rowAt(frame.storage, kind.binding.position).field === null;
        if (local) {
            if (frame.body.canSuspend && is<Declare<Use>>(kind)) {
                reserveHome(frame, kind.binding);
            }
            freshPrefix(frame);
        }
        const start = frame.written();
        writeStatement(reading, frame, initial);
        if (local && !frame.body.canSuspend && reading.body.statement(id).counted !== null) {
            declaration = frame.takeDeclaration(start);
        }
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
    if ((step === null && !post) || !again) {
        frame.begin();
        const native = !frame.body.canSuspend;
        const condition = test === null || post ? null : testLoop(reading, frame, test, node.exhausted, native);
        freshPrefix(frame);
        writeStatement(reading, frame, node.body);
        complete(reading, frame, node.onContinue);
        const advance = frame.written();
        if (step !== null) {
            writeStatement(reading, frame, step);
        }
        if (post && test !== null) {
            testLoop(reading, frame, test, node.exhausted, false);
        }
        const single = frame.written() === advance + 1;
        const body = frame.end();
        const range =
            declaration === null || condition === null || !single ? null : counted(frame, declaration, condition, body);
        const suite = range === null ? body : new Block(body.first, body.count - 1);
        writeCounter(frame, declaration, condition, range, suite);
    } else {
        const start = frame.body.canSuspend ? atEntry(frame) : truth(frame.link.tree, true);
        const first = frame.body.canSuspend ? frame.temporary(start, false) : null;
        if (first !== null) {
            frame.begin();
        }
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
        const simple = post || first !== null ? null : localAdvance(frame, next);
        if (simple !== null) {
            frame.begin();
            const condition = test === null ? null : testLoop(reading, frame, test, node.exhausted, true);
            const range =
                declaration === null || condition === null ? null : counted(frame, declaration, condition, next);
            if (range === null) {
                const owner = rowCount(frame.loops) - 1;
                editRow(frame.loops, owner).advance = simple;
            }
            freshPrefix(frame);
            writeStatement(reading, frame, node.body);
            if (range === null && !alwaysLeaves(reading, node.body)) {
                frame.statement(simple);
            }
            const body = frame.end();
            writeCounter(frame, declaration, condition, range, body);
        } else {
            if (declaration !== null) {
                frame.statement(declaration);
            }
            const flag = first ?? frame.temporary(start, false);
            if (first === null) {
                frame.begin();
            }
            advanceStep(frame, advance, flag, next);
            if (!post && test !== null) {
                testLoop(reading, frame, test, node.exhausted, false);
                freshPrefix(frame);
            }
            writeStatement(reading, frame, node.body);
            const body = frame.end();
            frame.statement(new While(null, body));
        }
    }
    loopLabel(frame, node.label);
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
        if (silent) {
            frame.loud = loud;
        } else {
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
    labelChain(reading, frame, id, new LabelSubject(subject.base, present), at + 1);
    const no = frame.end();
    branch(frame, first, middle, new If(test, yes, no));
}

// The handler around a suspended body does not handle an error of closing it.
function passClose(frame: mut<Frame>, name: Id<Binding> | null, surrounds: boolean): void {
    if (!surrounds || name === null) {
        return;
    }
    const closing = closingFrame(frame);
    frame.begin();
    const error = reference(frame.link.tree, name);
    const failure = take(frame.link.tree, error);
    frame.statement(new Raise(failure));
    const pass = frame.end();
    frame.statement(new If(closing, pass, null));
    frame.loud += 1;
}

function caughtStep(reading: Reading, frame: mut<Frame>, body: StatementRef, choice: CatchSuite | null): Block {
    const entered = frame.loud;
    const first = frame.mark();
    const code = inside(reading, frame, body);
    const silent = frame.loud === entered;
    if (choice === null || !reading.body.statement(choice.body).reachable) {
        return code;
    }
    const error = choice.error;
    const waits = pauses(frame, choice.body);
    const surrounds = frame.mark() !== first;
    let name: Id<Binding> | null = null;
    if (surrounds && error === null) {
        name = frame.link.tree.bindings.add(temporary("error", 1));
    }
    let received = false;
    if (error !== null) {
        const home = rowAt(frame.storage, error.position);
        const held = home.type === null || home.field !== null;
        if (waits && !held) {
            // A wait divides the handler into parts, and a name of one part is unknown in the next one.
            reserveHome(frame, error);
        }
        received = held || frame.kept(error);
        name = received ? frame.link.tree.bindings.add(new Binding("error")) : frame.name(error);
    }
    const before = frame.mark();
    if (!waits) {
        frame.begin();
        passClose(frame, name, surrounds);
        if (received) {
            receiveError(reading, frame, error, name);
        }
        writeStatement(reading, frame, choice.body);
        const handler = frame.end();
        if (frame.mark() !== before) {
            throw new Error("Expected a handler without a wait");
        }
        if (silent) {
            frame.loud = entered;
            return code;
        }
        frame.begin();
        frame.statement(new Protect(code, new Handler(name, handler), null));
        return frame.end();
    }
    // A handler that waits stands behind the protected body.
    frame.begin();
    writeStatement(reading, frame, choice.body);
    const handler = frame.end();
    const after = frame.mark();
    frame.begin();
    const resumes = returning(frame, before, after);
    const handling = frame.temporary(resumes, false);
    const protecting = negated(frame.link.tree, handling);
    frame.begin();
    passClose(frame, name, surrounds);
    receiveError(reading, frame, error, name);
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
        // A local end can require work on the fallthrough. After that work
        // the explicit suite still owes the pending transfer.
        if (exit.reachable && frame.passes()) {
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
        if (exit.reachable && frame.passes() && comes(exit, enter.at(i))) {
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
    const tag = frame.link.tree.bindings.add(temporary("tag", 1));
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

export function request(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    if (is<Producer>(protocol)) {
        return producer(reading, frame, loop, source);
    }
    const sourceType = reading.body.expression(loop.source.expression).type;
    const itemType = reading.body.binding(loop.item).type;
    const iterable =
        !reading.program.types.kind(sourceType).same(kindList) ||
        reading.program.implicit(itemType) ||
        frame.link.layout.bits.has(itemType);
    const nativeFor =
        iterable &&
        is<Elements>(protocol) &&
        loop.deliver.sourceUnchanged &&
        loop.waiting === null &&
        protocol.index === null;
    const protectedLoop = loop.close !== null;
    if (protectedLoop) {
        frame.begin();
    }
    if (nativeFor) {
        each(reading, frame, loop, source);
        exhaust(reading, frame, loop);
    } else {
        const round = nextItem(reading, frame, loop, source);
        if (round.held && rowAt(frame.storage, loop.item.position).field !== null) {
            freshPrefix(frame);
        }
        writeStatement(reading, frame, loop.body);
        complete(reading, frame, loop.onContinue);
        const body = frame.end();
        frame.statement(new While(round.test, body));
        loopLabel(frame, loop.label);
    }
    if (protectedLoop) {
        const code = frame.end();
        frame.begin();
        close(reading, frame, loop);
        const cleanup = frame.end();
        frame.statement(new Protect(code, null, cleanup));
    }
}

// The items of a list that nothing changes, in the loop of Mojo.
function each(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    const home = rowAt(frame.storage, loop.item.position);
    const direct = home.field === null && !home.guarded;
    const name = eachItem(reading, frame, loop, direct);
    writeStatement(reading, frame, loop.body);
    complete(reading, frame, loop.onContinue);
    const body = frame.end();
    const binder = direct && frame.aliasesUsed.at(loop.item.position) === 0 ? null : name;
    frame.statement(new For(binder, source, body));
    loopLabel(frame, loop.label);
}

function producer(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    producedItem(reading, frame, loop, source);
    writeStatement(reading, frame, loop.body);
    complete(reading, frame, loop.onContinue);
    const body = frame.end();
    frame.statement(new While(null, body));
    loopLabel(frame, loop.label);
}
