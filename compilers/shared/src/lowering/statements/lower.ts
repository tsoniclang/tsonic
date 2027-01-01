import { LocalDeclaration } from "../../core/bodies/builder.js";
import {
    type BodyStamps,
    type StatementRef,
    Point,
    Acquire,
    Test,
    Complete,
    Enter,
    Install,
    Leave as LeavePhase,
    ProofOnly as ProofOnlyPhase,
    Resume,
} from "../../core/bodies/structure.js";
import type { Child } from "../../core/bodies/links.js";
import {
    LoopControl,
    LoopTest,
    Arm,
    ArmRoute,
    Branch as If,
    BreakLoop,
    Choose as Switch,
    ContinueLoop,
    Cursor,
    Elements,
    Evaluate,
    Handler as Catch,
    Loop as Cycle,
    Producer,
    Protected,
    ProtectedOffers,
    ProtectedParts,
    type Protocol,
    ReturnValue,
    Scalars,
    Sequence as BlockSequence,
} from "../../core/bodies/statements.js";
import type { ScopeId } from "../../core/storage/marks.js";

import { Range } from "../../typing/context/requests.js";
import { type Fragment, freePlaces } from "../frame/required.js";
import type { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import type { Body } from "../../core/bodies/body.js";
import { type Constant, type ConstantId, ScalarConstant } from "../../core/storage/constant.js";
import { Write } from "../../core/operations/transfer.js";
import { Block } from "../../core/storage/block.js";
import {
    Choose,
    Finalizer,
    Handler as Caught,
    Leave,
    Loop as Repeat,
    Protect as Guard,
    ReturnExit,
    Scope,
} from "../../core/operations/control.js";
import type { ClosureKey } from "../../core/storage/key.js";
import { Origin, roleClosing, roleCondition, roleResult, roleWritten } from "../../core/storage/origin.js";
import type { Operand } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { truth } from "../../types/domains/value.js";
import { kindBoolean, kindNever, kindString, kindUInt32, kindVoid } from "../../types/domains/domains.js";
import { ownedPassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { Reports } from "../../diagnostics/reports.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { BodyResult, type TypedBody, type TypedRows } from "../../typing/rows/body.js";
import { ArrowValue, type ExpressionId, type TypedExpression } from "../../typing/rows/expressions.js";
import {
    Branch,
    CursorCalls,
    type TypedStatement,
    SwitchChoice,
    Break,
    Combine,
    Continue,
    Declaration,
    Evaluation,
    Expecting,
    type Handler,
    Iteration,
    Loop,
    Protect,
    Relaying,
    Return,
    Sequence,
    Settling,
    type StatementId,
    Store,
    Throw,
    Extend,
    Splitting,
    Unpacking,
    UnpackingList,
    Update,
    Yielding,
} from "../../typing/rows/statements.js";
import { expect, PatternBindings, unpack } from "./patterns.js";
import { Arrows, enclosed } from "../expressions/closures.js";
import { begin } from "../frame/construction.js";
import { assign } from "./assignment.js";
import { predicate } from "../values/conditions.js";
import { condition as testExpression, discard, expression, granted } from "../expressions/expressions.js";
import { caught, thrown } from "./failure.js";
import { type Enclosed, Frame, Numbers, Surroundings, type Targets } from "../frame/frame.js";
import { relay, Walk } from "./iteration.js";
import { guard, jump } from "./loops.js";
import { split } from "./splits.js";
import { beginOffer, give, own, start } from "../expressions/suspension.js";
import { widenInput } from "../places/unions.js";
import { constant, install } from "../values/values.js";

function nested(frame: mut<Frame>): ScopeId {
    const parent = frame.scope();
    return frame.builder.scope(parent);
}

function closeSequence(frame: mut<Frame>, scope: ScopeId, enter: Point, fallthrough: Point): void {
    const children = frame.occurrences.sequence();
    const block = new BlockSequence(frame.builder.scopeRef(scope), move(children), enter, fallthrough);
    frame.occurrences.endStatement(frame.builder, move(block));
}

function sequence(frame: mut<Frame>, rows: TypedRows, group: Sequence): void {
    let names: PatternBindings | null = group.open ? new PatternBindings(rows, group) : null;
    for (let i: uint32 = 0; i < group.count; i += 1) {
        step(frame, rows, rows.child(group, i), names);
        if (frame.stopped()) {
            return;
        }
    }
}

class Predicate implements ImplicitlyCopyable {
    readonly value: Operand;
    readonly take: Point | null;

    constructor(value: Operand, take: Point | null) {
        this.value = value;
        this.take = take;
    }
}

// Only the truth value can outlive the owners created by the test.
function condition(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Predicate | null {
    const scope = frame.scope();
    const row = rows.expressions.at(id);
    const origin = new Origin(row.node, roleCondition);
    frame.beginExpression();
    const value = testExpression(frame, rows, id);
    if (frame.stopped()) {
        return null;
    }
    let test: Operand | null;
    let take: Point | null = null;
    if (value !== null && rows.known.test(rows.expressions, id) === null) {
        const result = frame.builder.temporary(row.type, scope);
        const place = frame.builder.place(result);
        take = frame.builder.point(new Install());
        frame.emitAt(origin, new Write(place, value, null), take);
        test = place;
    } else {
        test = predicate(frame, rows, id, value);
    }
    frame.endExpression(origin);
    return test === null ? null : new Predicate(test, take);
}

// One test of a chain, with the block for the answer yes.
class Decision {
    readonly node: NodeId;
    readonly test: Predicate;
    readonly yes: Block;
    readonly other: boolean;

    constructor(node: NodeId, test: Predicate, yes: Block, other: boolean) {
        this.other = other;
        this.node = node;
        this.test = test;
        this.yes = yes;
    }
}

// A chain of branches can have as many as a union has members, so it is followed in a loop.
function branch(frame: mut<Frame>, rows: TypedRows, first: Branch): void {
    let chain = createList<Decision>();
    let current = first;
    while (true) {
        const test = condition(frame, rows, current.test);
        if (frame.stopped()) {
            return;
        }
        if (test === null) {
            const value = frame.occurrences.child(frame.builder.point(new Complete()));
            frame.occurrences.endStatement(frame.builder, new Evaluate<Child>(value));
            break;
        }
        frame.arm();
        statement(frame, rows, current.yes);
        if (frame.stopped()) {
            return;
        }
        const yes = frame.end();
        appendRow(chain, new Decision(rows.expressions.at(current.test).node, test, yes, current.no !== null));
        frame.arm();
        const no = current.no;
        if (no === null) {
            break;
        }
        const row = rows.statements.at(no);
        const next = row.action;
        if (!is<Branch>(next)) {
            statement(frame, rows, no);
            if (frame.stopped()) {
                return;
            }
            break;
        }
        if (!frame.admit(row.node)) {
            return;
        }
        frame.occurrences.statement(frame.builder, new Origin(row.node, roleWritten));
        current = next;
    }
    while (rowCount(chain) !== 0) {
        const decision = popRow(chain);
        const no = frame.end();
        const point = frame.occurrences.decision();
        frame.emitAt(
            new Origin(decision.node, roleCondition),
            new Choose(decision.test.value, decision.yes, no),
            point,
        );
        const test = frame.occurrences.child(decision.test.take ?? point);
        const positive = frame.occurrences.branch();
        const negative = decision.other ? frame.occurrences.branch() : null;
        frame.occurrences.endStatement(frame.builder, new If<Child>(test, positive, negative));
    }
}

class Label {
    readonly origin: Origin;
    readonly operand: Operand;
    readonly point: Point;
    readonly body: Block;

    constructor(origin: Origin, operand: Operand, point: Point, body: Block) {
        this.origin = origin;
        this.operand = operand;
        this.point = point;
        this.body = body;
    }
}

// Each suspended miss owns the next test. No body appears in two proof blocks.
function decisions(frame: mut<Frame>, labels: mut<List<Label>>): void {
    while (rowCount(labels) !== 0) {
        const key = popRow(labels);
        const no = frame.end();
        frame.emitAt(key.origin, new Choose(key.operand, key.body, no), key.point);
    }
}

function choice(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: SwitchChoice): void {
    const origin = new Origin(node, roleWritten);
    const scope = nested(frame);
    const loop = frame.loop();
    frame.begin(scope, loop);
    const source = rows.expressions.at(action.subject);
    const held = granted(frame, rows, action.subject, readPassing);
    if (frame.stopped()) {
        return;
    }
    const subject = frame.occurrences.child(frame.builder.point(new Acquire()));
    if (held === null) {
        frame.endExpression(origin);
        frame.occurrences.endStatement(frame.builder, new Evaluate<Child>(subject));
        return;
    }
    const kept = frame.builder.loan(source.type, readPassing, scope, null);
    const place = frame.builder.place(kept);
    frame.emitAt(origin, new Write(place, held, null), subject.take);
    const cases = rows.switches.at(action.arms);
    let arms = createList<Arm<Child>>();
    let labels = createList<Label>();
    let miss: StatementRef | null = null;
    for (let i: uint32 = 0; i < rowCount(cases); i += 1) {
        const arm = rowAt(cases, i);
        const site = new Origin(arm.node, roleCondition);
        const last = i + 1 === rowCount(cases);
        const count = rowCount(arm.keys);
        const grouped = count > 1 && !last;
        const logical = frame.targets.primitive(kindBoolean);
        const matched = grouped ? frame.temporary(logical) : null;
        let keys = createList<Child>();
        let constants = createList<ConstantId>();
        let pending = createList<Label>();
        const firstPhase = frame.builder.phaseCount();
        let test: Operand | null = null;
        let point: Point | null = null;
        for (let k: uint32 = 0; k < count; k += 1) {
            const key = rowAt(arm.keys, k);
            const keySite = new Origin(rows.expressions.at(key.test).node, roleCondition);
            frame.retain(key.subject, kept);
            const answer = condition(frame, rows, key.test);
            const value = frame.release();
            if (frame.stopped()) {
                return;
            }
            if (answer === null) {
                throw new Error("Missing checked switch key");
            }
            if (value !== null) {
                appendRow(constants, value);
            }
            const at = frame.occurrences.decision();
            appendRow(keys, frame.occurrences.child(answer.take ?? at));
            if (last || grouped) {
                frame.arm();
                if (matched !== null) {
                    const yes = constant(frame, logical, truth(true));
                    install(frame, keySite, matched, yes);
                }
                const hit = frame.end();
                appendRow(pending, new Label(keySite, answer.value, at, hit));
                frame.arm();
            } else {
                test = answer.value;
                point = at;
            }
        }
        if (matched !== null) {
            const no = constant(frame, logical, truth(false));
            install(frame, site, matched, no);
            test = frame.builder.place(matched);
            point = frame.builder.point(new Test());
        }
        decisions(frame, pending);
        const endPhase = frame.builder.phaseCount();
        // Typing proved that there is no miss beyond the final clause.
        if (!last) {
            frame.arm();
        }
        statement(frame, rows, arm.body);
        if (frame.stopped()) {
            return;
        }
        const body = frame.occurrences.branch();
        if (!last) {
            if (test === null || point === null) {
                throw new Error("Non-final switch clause has no test");
            }
            const block = frame.end();
            appendRow(labels, new Label(site, test, point, block));
            frame.arm();
        }
        if (arm.otherwise) {
            miss = body;
        }
        if (!arm.otherwise && count !== 0 && rowCount(constants) === count) {
            let points = createList<Point>();
            for (let phase = firstPhase; phase < endPhase; phase += 1) {
                appendRow(points, new Point(subject.take.node, phase));
            }
            appendRow(
                arms,
                new Arm<Child>(
                    move(keys),
                    null,
                    new ArmRoute(grouped ? point : null, body),
                    move(constants),
                    move(points),
                ),
            );
        } else {
            appendRow(arms, new Arm<Child>(move(keys), null, new ArmRoute(grouped ? point : null, body), null, null));
        }
    }
    decisions(frame, labels);
    frame.endExpression(origin);
    frame.occurrences.endStatement(frame.builder, new Switch<Child>(subject, move(arms), miss));
}

function iteration(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Loop): void {
    const origin = new Origin(node, roleWritten);
    const outer = frame.loop();
    const scope = nested(frame);
    frame.begin(scope, outer);
    if (action.initializer !== null) {
        statement(frame, rows, action.initializer);
    }
    if (frame.stopped()) {
        return;
    }
    const loop = frame.newLoop();
    frame.begin(scope, loop);
    let exhausted = action.test === null || action.late ? null : guard(frame, rows, action.test, loop);
    const entered = action.test === null || action.late || exhausted !== null;
    if (frame.stopped()) {
        return;
    }
    if (entered) {
        statement(frame, rows, action.body);
    }
    if (frame.stopped()) {
        return;
    }
    const body = frame.end();
    const onContinue = frame.builder.point(new Resume());
    frame.begin(scope, loop);
    if (entered && action.step !== null) {
        statement(frame, rows, action.step);
    }
    if (action.test !== null && action.late) {
        exhausted = guard(frame, rows, action.test, loop);
    }
    const repeats = action.test === null || !action.late || exhausted !== null;
    if (frame.stopped()) {
        return;
    }
    const step = frame.end();
    frame.emit(origin, new Repeat(loop, body, step), new ProofOnlyPhase());
    const block = frame.end();
    frame.emit(origin, new Scope(scope, block), new ProofOnlyPhase());
    const initial = action.initializer === null ? null : frame.occurrences.branch();
    const inner = frame.occurrences.branch();
    const change = entered && (action.step !== null || !repeats) ? frame.occurrences.branch() : null;
    const decision = exhausted === null ? null : frame.occurrences.decision();
    const test = decision === null ? null : frame.occurrences.child(decision);
    const onBreak = frame.builder.point(new LeavePhase());
    const cycle = new Cycle<Child>(
        initial,
        test,
        new LoopTest(action.late, exhausted),
        new LoopControl(inner, onContinue, onBreak, action.label),
        change,
    );
    frame.occurrences.endStatement(frame.builder, move(cycle));
}

function visited(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Iteration): void {
    const walk = Walk.open(frame, rows, node, action.source, action.bound);
    if (walk === null) {
        return;
    }
    const deliver = walk.item(frame, rows, action);
    const bound = action.bound;
    const item = frame.builder.binding(frame.slot(action.item));
    let protocol: Protocol<Child> = new Producer();
    if (bound !== null) {
        if (is<CursorCalls>(bound)) {
            protocol = new Cursor<Child>(frame.occurrences.child(walk.request));
        } else if (frame.targets.kind(bound).same(kindString)) {
            const counter = frame.targets.primitive(kindUInt32);
            const position = frame.temporary(counter);
            protocol = new Scalars(frame.builder.binding(position));
        } else {
            protocol = new Elements(null);
        }
    }
    statement(frame, rows, action.body);
    if (frame.stopped()) {
        return;
    }
    walk.close(frame, move(protocol), item, deliver, action.label);
}

// A part of a protected region is one scope.
function part(frame: mut<Frame>, rows: TypedRows, id: StatementId): Block {
    frame.arm();
    statement(frame, rows, id);
    return frame.end();
}

function handled(frame: mut<Frame>, rows: TypedRows, action: Handler, type: TypeId): Caught | null {
    const row = rows.statements.at(action.body);
    const group = row.action;
    if (!is<Sequence>(group)) {
        throw new Error("Missing block of a handler");
    }
    if (!frame.admit(row.node)) {
        return null;
    }
    const loop = frame.loop();
    frame.arm();
    const scope = nested(frame);
    frame.begin(scope, loop);
    frame.occurrences.statement(frame.builder, new Origin(row.node, roleWritten));
    const enter = frame.builder.point(new Enter());
    const error = caught(frame, rows, action, type);
    sequence(frame, rows, group);
    if (frame.stopped()) {
        return null;
    }
    const block = frame.end();
    frame.emit(new Origin(row.node, roleWritten), new Scope(scope, block), new ProofOnlyPhase());
    const outer = frame.end();
    const fallthrough = frame.builder.point(new LeavePhase());
    closeSequence(frame, scope, enter, fallthrough);
    return new Caught(error, outer);
}

function guarded(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Protect): void {
    const origin = new Origin(node, roleWritten);
    const enter = frame.builder.point(new Enter());
    const last = action.finalizer;
    let pending: SlotId | null = null;
    // Whatever leaves the finalizer also leaves the scope of the waiting error.
    if (last !== null) {
        frame.beginExpression();
        const scope = frame.scope();
        pending = frame.builder.local(
            action.error,
            ownedPassing,
            new LocalDeclaration(null, scope, true, frame.occurrences.enclosing()),
        );
    }
    const body = part(frame, rows, action.body);
    const handler =
        frame.stopped() || action.handler === null ? null : handled(frame, rows, action.handler, action.error);
    if (frame.stopped()) {
        return;
    }
    if (last === null || pending === null) {
        frame.emitAt(origin, new Guard(body, handler, null), enter);
    } else {
        const block = part(frame, rows, last);
        if (frame.stopped()) {
            return;
        }
        frame.emitAt(origin, new Guard(body, handler, new Finalizer(pending, block)), enter);
        frame.endExpression(origin);
    }
    const protectedBody = frame.occurrences.branch();
    let rescue: Catch | null = null;
    if (handler !== null && action.handler !== null) {
        const error = action.handler.error === null ? null : frame.builder.binding(handler.error);
        rescue = new Catch(error, frame.occurrences.branch());
    }
    const finalizer = last === null ? null : frame.occurrences.branch();
    const after = frame.builder.point(new Complete());
    const parts = new ProtectedParts(
        protectedBody,
        rescue,
        finalizer,
        pending === null ? null : frame.builder.binding(pending),
    );
    const offers = new ProtectedOffers(false, false);
    frame.occurrences.endStatement(frame.builder, new Protected(parts, offers, after));
}

// The value of a `return` that a finalizer replaces, or that is never reached. It waits in a slot of its own type.
function abandoned(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Return): void {
    const origin = new Origin(node, roleResult);
    let staged: Point | null = null;
    let slot: SlotId | null = null;
    frame.beginExpression();
    if (action.value !== null) {
        const mode = frame.output.access;
        const type = rows.expressions.at(action.value).type;
        const value = granted(frame, rows, action.value, mode);
        if (frame.stopped()) {
            return;
        }
        if (value !== null) {
            slot = frame.builder.result(type, mode);
            staged = install(frame, origin, slot, value);
        } else if (!frame.targets.kind(type).same(kindVoid)) {
            resultStatement(frame, origin, action, null, null);
            return;
        }
    }
    resultStatement(frame, origin, action, new ReturnExit(slot), staged);
}

function returned(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Return): void {
    const origin = new Origin(node, roleResult);
    let staged: Point | null = null;
    let result: SlotId | null;
    frame.beginExpression();
    if (action.value === null) {
        result = frame.returning();
    } else {
        const mode = frame.output.access;
        const source = rows.expressions.at(action.value);
        const input = granted(frame, rows, action.value, mode);
        const type = frame.output.type;
        const value = widenInput(frame, source, source.type, type, input);
        if (frame.stopped()) {
            return;
        }
        if (value === null && !frame.targets.kind(source.type).same(kindVoid)) {
            resultStatement(frame, origin, action, null, null);
            return;
        }
        result = frame.returning();
        staged = install(frame, origin, result, value);
    }
    resultStatement(frame, origin, action, new ReturnExit(result), staged);
}

function resultStatement(
    frame: mut<Frame>,
    origin: Origin,
    action: Return,
    result: ReturnExit | null,
    staged: Point | null,
): void {
    if (result === null) {
        frame.endExpression(origin);
        frame.occurrences.interrupted(frame.builder, origin, frame.targets.primitive(kindNever));
        return;
    }
    const leave = frame.builder.point(new LeavePhase());
    const value = action.value === null ? null : frame.occurrences.child(leave);
    frame.emitAt(origin, new Leave(result), leave);
    frame.endExpression(origin);
    frame.occurrences.endStatement(frame.builder, new ReturnValue<Child>(value, leave, staged));
}

function statement(frame: mut<Frame>, rows: TypedRows, id: StatementId): void {
    let names: PatternBindings | null = null;
    step(frame, rows, id, names);
}

function step(frame: mut<Frame>, rows: TypedRows, id: StatementId, names: mut<PatternBindings | null>): void {
    const row = rows.statements.at(id);
    if (!frame.admit(row.node)) {
        return;
    }
    const action = row.action;
    if (names !== null && is<Declaration>(action)) {
        const input = names.input(action.local);
        if (input !== null) {
            frame.bindPart(action.local, input);
            return;
        }
    }
    frame.occurrences.statement(frame.builder, new Origin(row.node, roleWritten));
    if (is<Expecting>(action)) {
        expect(frame, rows, row.node, action, names);
    } else if (is<Sequence>(action) && action.open) {
        const enter = frame.builder.point(new Enter());
        frame.beginPattern();
        sequence(frame, rows, action);
        if (!frame.stopped()) {
            const scope = frame.scope();
            frame.endPattern(new Origin(row.node, roleWritten));
            const fallthrough = frame.builder.point(new LeavePhase());
            closeSequence(frame, scope, enter, fallthrough);
        }
    } else if (is<Unpacking | UnpackingList>(action)) {
        if (names === null) {
            throw new Error("Unpacking outside a pattern");
        }
        unpack(frame, rows, row.node, action, names);
    } else if (is<Splitting>(action)) {
        split(frame, rows, row.node, action);
    } else if (is<Sequence>(action) || (is<Store>(action) && rows.refused.lookup(action.target.position, 0) !== null)) {
        // A refused field installation has no evaluation. Its empty block
        // still occupies the arm the constructor checker must follow.
        const enter = frame.builder.point(new Enter());
        const scope = nested(frame);
        const loop = frame.loop();
        frame.begin(scope, loop);
        if (is<Sequence>(action)) {
            sequence(frame, rows, action);
        }
        if (frame.stopped()) {
            return;
        }
        const block = frame.end();
        frame.emit(new Origin(row.node, roleWritten), new Scope(scope, block), new ProofOnlyPhase());
        const fallthrough = frame.builder.point(new LeavePhase());
        closeSequence(frame, scope, enter, fallthrough);
    } else if (is<Declaration | Store | Settling | Update | Extend | Combine>(action)) {
        assign(frame, rows, row.node, action);
    } else if (is<Evaluation>(action)) {
        frame.beginExpression();
        discard(frame, rows, action.expression);
        if (!frame.stopped()) {
            frame.endExpression(new Origin(row.node, roleWritten));
            const value = frame.occurrences.child(frame.builder.point(new Complete()));
            frame.occurrences.endStatement(frame.builder, new Evaluate<Child>(value));
        }
    } else if (is<Return>(action)) {
        if (rows.abandons(id)) {
            abandoned(frame, rows, row.node, action);
        } else {
            returned(frame, rows, row.node, action);
        }
    } else if (is<SwitchChoice>(action)) {
        choice(frame, rows, row.node, action);
    } else if (is<Branch>(action)) {
        branch(frame, rows, action);
    } else if (is<Loop>(action)) {
        iteration(frame, rows, row.node, action);
    } else if (is<Iteration>(action)) {
        visited(frame, rows, row.node, action);
    } else if (is<Relaying>(action)) {
        relay(frame, rows, row.node, action);
    } else if (is<Throw>(action)) {
        thrown(frame, rows, row.node, action);
    } else if (is<Yielding>(action)) {
        beginOffer(frame);
        const value = expression(frame, rows, action.value);
        if (frame.stopped()) {
            return;
        }
        if (value === null) {
            const origin = new Origin(row.node, roleWritten);
            frame.endExpression(origin);
            frame.endExpression(origin);
            frame.occurrences.interrupted(frame.builder, origin, frame.targets.primitive(kindNever));
            return;
        }
        const offer = give(frame, rows, row.node, action, value);
        frame.occurrences.endStatement(frame.builder, move(offer));
    } else if (is<Protect>(action)) {
        guarded(frame, rows, row.node, action);
    } else if (is<Break>(action)) {
        const leave = jump(frame, row.node, true, action.loops);
        const loop = frame.loopStatement(frame.loopBehind(action.loops));
        frame.occurrences.endStatement(frame.builder, new BreakLoop(loop, leave));
    } else if (is<Continue>(action)) {
        const leave = jump(frame, row.node, false, action.loops);
        const loop = frame.loopStatement(frame.loopBehind(action.loops));
        frame.occurrences.endStatement(frame.builder, new ContinueLoop(loop, leave));
    } else {
        throw new Error("Unknown typed statement");
    }
}

export class LoweringInputs {
    readonly arrows: borrow<Arrows, arrows>;
    readonly targets: borrow<Targets, targets>;

    constructor(arrows: Arrows, targets: Targets) {
        this.arrows = arrows;
        this.targets = targets;
    }
}

// Lower only the selected operand and its arrows, with no inputs from the enclosing body.
export function operand(
    stamps: mut<BodyStamps>,
    fragment: Fragment,
    inputs: LoweringInputs,
    constants: mut<Arena<Constant>>,
    reports: mut<Reports>,
): List<Body> | null {
    const rows: borrow<TypedRows> = fragment.rows;
    const row = rows.expressions.at(fragment.input);
    const output = new BodyResult(row.type, ownedPassing, false);
    let group = new Group(inputs.arrows, inputs.targets, true, constants.count());
    const targets: borrow<Targets> = inputs.targets;
    const around = new Surroundings(stamps.next(), group.numbers, freePlaces(rows, fragment.range));
    let frame = new Frame(output, around, targets, constants, reports);
    if (!frame.admit(row.node)) {
        return null;
    }
    const origin = new Origin(row.node, roleWritten);
    frame.occurrences.statement(frame.builder, origin);
    const enter = frame.builder.point(new Enter());
    frame.occurrences.statement(frame.builder, origin);
    const action = new Return(fragment.input);
    returned(frame, rows, row.node, action);
    if (frame.stopped()) {
        return null;
    }
    const scope = frame.builder.root;
    const fallthrough = frame.builder.point(new LeavePhase());
    closeSequence(frame, scope, enter, fallthrough);
    const root = move(frame).finish();
    if (!group.inside(stamps, rows, fragment.range, constants, reports)) {
        return null;
    }
    group.put(0, move(root), null);
    return group.finish(constants);
}

function lowerBody(
    body: TypedBody,
    around: Surroundings,
    targets: Targets,
    constants: mut<Arena<Constant>>,
    reports: mut<Reports>,
): Body | null {
    const root = body.rows.statements.at(body.root);
    const group = root.action;
    if (!is<Sequence>(group)) {
        throw new Error("Missing function block");
    }
    let frame = new Frame(body, around, targets, constants, reports);
    if (!frame.admit(root.node)) {
        return null;
    }
    frame.occurrences.statement(frame.builder, new Origin(root.node, roleWritten));
    const enter = frame.builder.point(new Enter());
    begin(frame, root.node);
    start(frame, body.generator);
    own(frame, body.rows.locals);
    sequence(frame, body.rows, group);
    if (frame.stopped()) {
        return null;
    }
    const fallthrough = frame.builder.point(new LeavePhase());
    const end = new Leave(new ReturnExit(frame.object));
    if (body.fallsThrough) {
        frame.emitAt(new Origin(root.node, roleClosing), end, fallthrough);
    }
    const scope = frame.builder.root;
    closeSequence(frame, scope, enter, fallthrough);
    return move(frame).finish();
}

export function gather(rows: TypedRows, range: Range, found: mut<Arrows>): void {
    for (let i = range.first; i < range.end; i += 1) {
        if (rows.hasRequests) {
            i = range.next(i);
        }
        const row = rows.expressions.at(new Id<TypedExpression>(i));
        const form = row.meaning;
        if (!is<ArrowValue>(form)) {
            continue;
        }
        const body: borrow<TypedBody> = rowAt(rows.arrows, form.body);
        found.insert(form.arrow, row.type, body.suspension);
        const inner: borrow<TypedRows> = body.rows;
        gather(inner, new Range(inner, 0, inner.expressions.count()), found);
    }
}

// The arrows inside a function, in the order of their nodes. `first` is the number of the first one.
export function arrowsOf(rows: TypedRows, first: uint32): Arrows {
    let found = new Arrows(first);
    gather(rows, new Range(rows, 0, rows.expressions.count()), found);
    return move(found);
}

// The bodies of a group while they are lowered. The function comes first.
class Group {
    private readonly first: uint32;
    private readonly targets: borrow<Targets, targets>;
    readonly numbers: Numbers;
    private bodies: List<Body | null>;

    private readonly firstConstant: uint32;
    private needsPredicates: boolean;

    constructor(arrows: Arrows, targets: Targets, operand: boolean, firstConstant: uint32) {
        this.targets = targets;
        this.firstConstant = firstConstant;
        this.needsPredicates = false;
        let numbers = new Numbers(operand);
        let bodies = createList<Body | null>();
        appendRow<Body | null>(bodies, null);
        for (let i: uint32 = 0; i < arrows.count(); i += 1) {
            const closure = new Id<ClosureKey>(arrows.first + i);
            numbers.add(arrows.node(closure), closure.position);
            appendRow<Body | null>(bodies, null);
        }
        this.first = arrows.first;
        this.numbers = move(numbers);
        this.bodies = move(bodies);
    }

    // An operand fragment does not inherit its enclosing function's tests.
    put(this: mut<Group>, position: uint32, body: owned<Body>, rows: TypedRows | null): void {
        if (rows !== null && !this.needsPredicates) {
            for (let i: uint32 = 0; i < rows.statements.count(); i += 1) {
                const action = rows.statements.at(new Id<TypedStatement>(i)).action;
                if (is<Loop>(action) && action.test !== null) {
                    this.needsPredicates = true;
                    break;
                }
                if (is<SwitchChoice>(action)) {
                    const arms = rows.switches.at(action.arms);
                    if (rowCount(arms) !== 0 && rowCount(rowAt(arms, 0).keys) !== 0) {
                        this.needsPredicates = true;
                        break;
                    }
                }
            }
        }
        exchangeRow<Body | null>(this.bodies, position, move(body));
    }

    // False if the work is refused.
    inside(
        this: mut<Group>,
        stamps: mut<BodyStamps>,
        rows: TypedRows,
        range: Range,
        constants: mut<Arena<Constant>>,
        reports: mut<Reports>,
    ): boolean {
        for (let i = range.first; i < range.end; i += 1) {
            if (rows.hasRequests) {
                i = range.next(i);
            }
            const form = rows.expressions.at(new Id<TypedExpression>(i)).meaning;
            if (!is<ArrowValue>(form)) {
                continue;
            }
            const typed: borrow<TypedBody> = rowAt(rows.arrows, form.body);
            const body = lowerBody(
                typed,
                new Surroundings(stamps.next(), this.numbers, enclosed(rows, form)),
                this.targets,
                constants,
                reports,
            );
            if (body === null) {
                return false;
            }
            const position = this.numbers.at(form.arrow).position - this.first;
            this.put(position + 1, move(body), typed.rows);
            const inner = new Range(typed.rows, 0, typed.rows.expressions.count());
            if (!this.inside(stamps, typed.rows, inner, constants, reports)) {
                return false;
            }
        }
        return true;
    }

    // A surviving loop or label can have either answer after specialization.
    private supplyPredicates(constants: mut<Arena<Constant>>): void {
        let yes = false;
        let no = false;
        for (let i = this.firstConstant; i < constants.count(); i += 1) {
            const value = constants.at(new Id<Constant>(i));
            const flag = is<ScalarConstant>(value) ? value.value.booleanValue() : null;
            if (flag !== null) {
                yes = yes || flag;
                no = no || !flag;
                if (yes && no) {
                    return;
                }
            }
        }
        const type = this.targets.primitive(kindBoolean);
        if (!no) {
            constants.add(new ScalarConstant(type, truth(false)));
        }
        if (!yes) {
            constants.add(new ScalarConstant(type, truth(true)));
        }
    }

    finish(this: mut<Group>, constants: mut<Arena<Constant>>): List<Body> {
        if (this.needsPredicates) {
            this.supplyPredicates(constants);
        }
        let result = createList<Body>();
        for (let i: uint32 = 0; i < rowCount(this.bodies); i += 1) {
            const body = exchangeRow<Body | null>(this.bodies, i, null);
            if (body === null) {
                throw new Error("Arrow without a body");
            }
            appendRow(result, move(body));
        }
        return move(result);
    }
}

// The body of the function, then those of its arrows.
export function lower(
    stamps: mut<BodyStamps>,
    body: TypedBody,
    inputs: LoweringInputs,
    constants: mut<Arena<Constant>>,
    reports: mut<Reports>,
): List<Body> | null {
    let group = new Group(inputs.arrows, inputs.targets, false, constants.count());
    const targets: borrow<Targets> = inputs.targets;
    const outer = lowerBody(
        body,
        new Surroundings(stamps.next(), group.numbers, createList<Enclosed>()),
        targets,
        constants,
        reports,
    );
    const range = new Range(body.rows, 0, body.rows.expressions.count());
    if (outer === null || !group.inside(stamps, body.rows, range, constants, reports)) {
        return null;
    }
    group.put(0, move(outer), body.rows);
    return group.finish(constants);
}
