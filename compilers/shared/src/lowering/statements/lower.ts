import { Range } from "../../typing/context/requests.js";
import { type Fragment, freePlaces } from "../frame/required.js";
import type { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import type { Body } from "../../core/bodies/body.js";
import type { Constant } from "../../core/storage/constant.js";
import type { Block } from "../../core/storage/block.js";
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
import { kindVoid } from "../../types/domains/domains.js";
import { ownedPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { BodyResult, type TypedBody, type TypedRows } from "../../typing/rows/body.js";
import { ArrowValue, type ExpressionId, type TypedExpression } from "../../typing/rows/expressions.js";
import {
    Branch,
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
import { expect, unpack } from "./patterns.js";
import { Arrows, enclosed } from "../expressions/closures.js";
import { begin } from "../frame/construction.js";
import { assign } from "./assignment.js";
import { predicate } from "../values/conditions.js";
import { discard, expression, granted } from "../expressions/expressions.js";
import { caught, thrown } from "./failure.js";
import { type Enclosed, Frame, Numbers, Surroundings, type Targets } from "../frame/frame.js";
import { relay, Walk } from "./iteration.js";
import { guard, jump } from "./loops.js";
import { split } from "./splits.js";
import { give, own, start } from "../expressions/suspension.js";
import { widen } from "../places/unions.js";
import { install } from "../values/values.js";

function sequence(frame: mut<Frame>, rows: TypedRows, group: Sequence): void {
    for (let i: uint32 = 0; i < group.count; i += 1) {
        statement(frame, rows, rows.child(group, i));
        if (frame.stopped()) {
            return;
        }
    }
}

// Only the truth value can outlive the owners created by the test.
function condition(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Operand | null {
    const scope = frame.scope();
    const row = rows.expressions.at(id);
    const origin = new Origin(row.node, roleCondition);
    frame.beginExpression();
    const value = expression(frame, rows, id);
    if (frame.stopped()) {
        return null;
    }
    let test: Operand | null = null;
    if (value !== null && rows.known.test(rows.expressions, id) === null) {
        const result = frame.builder.temporary(row.type, scope);
        install(frame, origin, result, value);
        test = frame.builder.place(result);
    } else {
        test = predicate(frame, rows, id, value);
    }
    frame.endExpression(origin);
    return test;
}

// One test of a chain, with the block for the answer yes.
class Decision {
    readonly node: NodeId;
    readonly test: Operand;
    readonly yes: Block;

    constructor(node: NodeId, test: Operand, yes: Block) {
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
            break;
        }
        frame.arm();
        statement(frame, rows, current.yes);
        if (frame.stopped()) {
            return;
        }
        const yes = frame.end();
        appendRow(chain, new Decision(rows.expressions.at(current.test).node, test, yes));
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
        current = next;
    }
    while (rowCount(chain) !== 0) {
        const decision = popRow(chain);
        const no = frame.end();
        frame.emit(new Origin(decision.node, roleCondition), new Choose(decision.test, decision.yes, no));
    }
}

function iteration(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Loop): void {
    const origin = new Origin(node, roleWritten);
    const outer = frame.loop();
    const scope = frame.builder.scope();
    frame.begin(scope, outer);
    if (action.initializer !== null) {
        statement(frame, rows, action.initializer);
    }
    if (frame.stopped()) {
        return;
    }
    const loop = frame.builder.loop();
    frame.begin(scope, loop);
    if (action.test !== null && !action.late) {
        guard(frame, rows, action.test, loop);
    }
    if (frame.stopped()) {
        return;
    }
    statement(frame, rows, action.body);
    if (frame.stopped()) {
        return;
    }
    const body = frame.end();
    frame.begin(scope, loop);
    if (action.step !== null) {
        statement(frame, rows, action.step);
    }
    if (action.test !== null && action.late) {
        guard(frame, rows, action.test, loop);
    }
    if (frame.stopped()) {
        return;
    }
    const step = frame.end();
    frame.emit(origin, new Repeat(loop, body, step));
    const block = frame.end();
    frame.emit(origin, new Scope(scope, block));
}

function visited(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Iteration): void {
    const walk = Walk.open(frame, rows, node, action.source, action.bound);
    if (walk === null) {
        return;
    }
    walk.item(frame, rows, action);
    statement(frame, rows, action.body);
    if (!frame.stopped()) {
        walk.close(frame);
    }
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
    const scope = frame.builder.scope();
    frame.begin(scope, loop);
    const error = caught(frame, rows, action, type);
    sequence(frame, rows, group);
    if (frame.stopped()) {
        return null;
    }
    const block = frame.end();
    frame.emit(new Origin(row.node, roleWritten), new Scope(scope, block));
    const outer = frame.end();
    return new Caught(error, outer);
}

function guarded(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Protect): void {
    const origin = new Origin(node, roleWritten);
    const last = action.finalizer;
    let pending: SlotId | null = null;
    // Whatever leaves the finalizer also leaves the scope of the waiting error.
    if (last !== null) {
        frame.beginExpression();
        const scope = frame.scope();
        pending = frame.builder.local(action.error, ownedPassing, null, scope, true);
    }
    const body = part(frame, rows, action.body);
    const handler =
        frame.stopped() || action.handler === null ? null : handled(frame, rows, action.handler, action.error);
    if (frame.stopped()) {
        return;
    }
    if (last === null || pending === null) {
        frame.emit(origin, new Guard(body, handler, null));
        return;
    }
    frame.openFinalizer();
    const block = part(frame, rows, last);
    frame.closeFinalizer();
    if (frame.stopped()) {
        return;
    }
    frame.emit(origin, new Guard(body, handler, new Finalizer(pending, block)));
    frame.endExpression(origin);
}

// The value of a `return` that a finalizer replaces, or that is never reached. It waits in a slot of its own type.
function abandoned(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Return): void {
    const origin = new Origin(node, roleResult);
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
            install(frame, origin, slot, value);
        } else if (!frame.targets.kind(type).same(kindVoid)) {
            frame.endExpression(origin);
            return;
        }
    }
    frame.emit(origin, new Leave(new ReturnExit(slot)));
    frame.endExpression(origin);
}

function returned(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Return): void {
    const origin = new Origin(node, roleResult);
    let result: SlotId | null = null;
    frame.beginExpression();
    if (action.value === null) {
        result = frame.returning();
    } else {
        const mode = frame.output.access;
        const source = rows.expressions.at(action.value);
        const input = granted(frame, rows, action.value, mode);
        const type = frame.output.type;
        const value = widen(frame, source, source.type, type, input);
        if (frame.stopped()) {
            return;
        }
        if (value === null && !frame.targets.kind(source.type).same(kindVoid)) {
            frame.endExpression(origin);
            return;
        }
        result = frame.returning();
        install(frame, origin, result, value);
    }
    frame.emit(origin, new Leave(new ReturnExit(result)));
    frame.endExpression(origin);
}

function statement(frame: mut<Frame>, rows: TypedRows, id: StatementId): void {
    const row = rows.statements.at(id);
    if (!frame.admit(row.node)) {
        return;
    }
    const action = row.action;
    if (is<Sequence>(action) && action.open) {
        frame.beginPattern();
        sequence(frame, rows, action);
        if (!frame.stopped()) {
            frame.endPattern(new Origin(row.node, roleWritten));
        }
    } else if (is<Unpacking | UnpackingList>(action)) {
        unpack(frame, rows, row.node, action);
    } else if (is<Splitting>(action)) {
        split(frame, rows, row.node, action);
    } else if (is<Expecting>(action)) {
        expect(frame, row.node, action);
    } else if (is<Sequence>(action)) {
        const scope = frame.builder.scope();
        const loop = frame.loop();
        frame.begin(scope, loop);
        sequence(frame, rows, action);
        if (frame.stopped()) {
            return;
        }
        const block = frame.end();
        frame.emit(new Origin(row.node, roleWritten), new Scope(scope, block));
    } else if (is<Declaration | Store | Settling | Update | Extend | Combine>(action)) {
        assign(frame, rows, row.node, action);
    } else if (is<Evaluation>(action)) {
        frame.beginExpression();
        discard(frame, rows, action.expression);
        if (!frame.stopped()) {
            frame.endExpression(new Origin(row.node, roleWritten));
        }
    } else if (is<Return>(action)) {
        if (rows.abandons(id)) {
            abandoned(frame, rows, row.node, action);
        } else {
            returned(frame, rows, row.node, action);
        }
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
        frame.beginExpression();
        const value = expression(frame, rows, action.value);
        if (frame.stopped()) {
            return;
        }
        give(frame, rows, row.node, action, value);
        frame.endExpression(new Origin(row.node, roleWritten));
    } else if (is<Protect>(action)) {
        guarded(frame, rows, row.node, action);
    } else if (is<Break>(action)) {
        jump(frame, row.node, true, action.loops);
    } else if (is<Continue>(action)) {
        jump(frame, row.node, false, action.loops);
    } else {
        throw new Error("Unknown typed statement");
    }
}

// Lower only the selected operand and its arrows, with no inputs from the enclosing body.
export function operand(
    fragment: Fragment,
    arrows: Arrows,
    targets: Targets,
    constants: mut<Arena<Constant>>,
    reports: mut<Reports>,
): List<Body> | null {
    const rows: borrow<TypedRows> = fragment.rows;
    const row = rows.expressions.at(fragment.input);
    const output = new BodyResult(row.type, ownedPassing, false);
    let group = new Group(arrows, true);
    const around = new Surroundings(group.numbers, freePlaces(rows, fragment.range));
    let frame = new Frame(output, around, targets, constants, reports);
    if (!frame.admit(row.node)) {
        return null;
    }
    returned(frame, rows, row.node, new Return(fragment.input));
    if (frame.stopped()) {
        return null;
    }
    const root = move(frame).finish();
    if (!group.inside(rows, fragment.range, targets, constants, reports)) {
        return null;
    }
    group.put(0, move(root));
    return group.finish();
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
    begin(frame, root.node);
    start(frame, body.generator);
    own(frame, body.rows.locals);
    sequence(frame, body.rows, group);
    if (frame.stopped()) {
        return null;
    }
    const end = new Leave(new ReturnExit(frame.object));
    if (body.fallsThrough) {
        frame.emit(new Origin(root.node, roleClosing), end);
    }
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
    readonly numbers: Numbers;
    private bodies: List<Body | null>;

    constructor(arrows: Arrows, operand: boolean) {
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

    put(this: mut<Group>, position: uint32, body: owned<Body>): void {
        exchangeRow<Body | null>(this.bodies, position, move(body));
    }

    // False if the work is refused.
    inside(
        this: mut<Group>,
        rows: TypedRows,
        range: Range,
        targets: Targets,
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
                new Surroundings(this.numbers, enclosed(rows, form)),
                targets,
                constants,
                reports,
            );
            if (body === null) {
                return false;
            }
            const position = this.numbers.at(form.arrow).position - this.first;
            this.put(position + 1, move(body));
            const inner = new Range(typed.rows, 0, typed.rows.expressions.count());
            if (!this.inside(typed.rows, inner, targets, constants, reports)) {
                return false;
            }
        }
        return true;
    }

    finish(this: mut<Group>): List<Body> {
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
    body: TypedBody,
    arrows: Arrows,
    targets: Targets,
    constants: mut<Arena<Constant>>,
    reports: mut<Reports>,
): List<Body> | null {
    let group = new Group(arrows, false);
    const outer = lowerBody(body, new Surroundings(group.numbers, createList<Enclosed>()), targets, constants, reports);
    const range = new Range(body.rows, 0, body.rows.expressions.count());
    if (outer === null || !group.inside(body.rows, range, targets, constants, reports)) {
        return null;
    }
    group.put(0, move(outer));
    return group.finish();
}
