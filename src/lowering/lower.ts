import type { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import type { Block } from "../core/block.js";
import { Choose, Finalizer, Handler as Caught, Leave, Loop as Repeat, Protect as Guard, returnExit, Scope } from "../core/control.js";
import { Origin, roleClosing, roleCondition, roleResult, roleWritten } from "../core/origin.js";
import type { Operand } from "../core/place.js";
import type { SlotId } from "../core/slot.js";
import type { TypeId } from "../types/type-rows.js";
import type { Reports } from "../diagnostics/reports.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../platform/list.js";
import type { Node, NodeId } from "../syntax/node.js";
import type { TypedBody, TypedRows } from "../typing/body.js";
import { ArrowValue, type ExpressionId, type TypedExpression } from "../typing/expressions.js";
import { Branch, Break, Continue, Declaration, Evaluation, type Handler, Loop, Protect, Return, Sequence, type StatementId,
    Store, Throw, Update } from "../typing/statements.js";
import { enclosed, Lowered, LoweredClosure } from "./closures.js";
import { begin } from "./construction.js";
import { assign } from "./assignment.js";
import { predicate } from "./conditions.js";
import { discard, expression, granted } from "./expressions.js";
import { caught, thrown } from "./failure.js";
import { type Enclosed, Frame, Numbers, Surroundings, type Targets } from "./frame.js";
import { guard, jump } from "./loops.js";
import { widen } from "./unions.js";
import { install } from "./values.js";

function sequence(frame: mut<Frame>, rows: TypedRows, group: Sequence): void {
    for (let i: uint32 = 0; i < group.count; i += 1) {
        statement(frame, rows, rows.child(group, i));
        if (frame.stopped()) return;
    }
}

// Only the truth value can outlive the owners created by the test.
function condition(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Operand | null {
    const scope = frame.scope();
    const row = rows.expressions.at(id);
    const origin = new Origin(row.node, roleCondition);
    frame.beginExpression();
    const value = expression(frame, rows, id);
    if (frame.stopped()) return null;
    let test: Operand | null = null;
    if (value !== null && rows.known.test(rows.expressions, id) === null) {
        const result = frame.builder.temporary(row.type, scope);
        install(frame, origin, result, value);
        test = frame.builder.place(result);
    } else test = predicate(frame, rows, id, value);
    frame.endExpression(origin);
    return test;
}

function branch(frame: mut<Frame>, rows: TypedRows, action: Branch): void {
    const test = condition(frame, rows, action.test);
    if (frame.stopped()) return;
    frame.arm();
    statement(frame, rows, action.yes);
    if (frame.stopped()) return;
    const yes = frame.end();
    frame.arm();
    if (action.no !== null) statement(frame, rows, action.no);
    if (frame.stopped()) return;
    const no = frame.end();
    if (test === null) return;
    const origin = new Origin(rows.expressions.at(action.test).node, roleCondition);
    frame.emit(origin, new Choose(test, yes, no));
}

function iteration(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Loop): void {
    const origin = new Origin(node, roleWritten);
    const outer = frame.loop();
    const scope = frame.builder.scope();
    frame.begin(scope, outer);
    if (action.initializer !== null) statement(frame, rows, action.initializer);
    if (frame.stopped()) return;
    const loop = frame.builder.loop();
    frame.begin(scope, loop);
    if (action.test !== null) guard(frame, rows, action.test, loop);
    if (frame.stopped()) return;
    statement(frame, rows, action.body);
    if (frame.stopped()) return;
    const body = frame.end();
    frame.begin(scope, loop);
    if (action.step !== null) statement(frame, rows, action.step);
    if (frame.stopped()) return;
    const step = frame.end();
    frame.emit(origin, new Repeat(loop, body, step));
    const block = frame.end();
    frame.emit(origin, new Scope(scope, block));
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
    if (!is<Sequence>(group)) throw new Error("Missing block of a handler");
    if (!frame.admit(row.node)) return null;
    const loop = frame.loop();
    frame.arm();
    const scope = frame.builder.scope();
    frame.begin(scope, loop);
    const error = caught(frame, rows, action, type);
    sequence(frame, rows, group);
    if (frame.stopped()) return null;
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
        pending = frame.temporary(action.error);
    }
    const body = part(frame, rows, action.body);
    const handler = frame.stopped() || action.handler === null ? null : handled(frame, rows, action.handler, action.error);
    if (frame.stopped()) return;
    if (last === null || pending === null) {
        frame.emit(origin, new Guard(body, handler, null));
        return;
    }
    const block = part(frame, rows, last);
    if (frame.stopped()) return;
    frame.emit(origin, new Guard(body, handler, new Finalizer(pending, block)));
    frame.endExpression(origin);
}

function returned(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Return): void {
    const origin = new Origin(node, roleResult);
    frame.beginExpression();
    if (action.value !== null) {
        const mode = frame.output.access;
        const source = rows.expressions.at(action.value);
        const input = granted(frame, rows, action.value, mode);
        const type = frame.output.type;
        const value = widen(frame, source, source.type, type, input);
        if (frame.stopped()) return;
        const result = frame.result;
        install(frame, origin, result, value);
    }
    frame.emit(origin, new Leave(returnExit));
    frame.endExpression(origin);
}

function statement(frame: mut<Frame>, rows: TypedRows, id: StatementId): void {
    const row = rows.statements.at(id);
    if (!frame.admit(row.node)) return;
    const action = row.action;
    if (is<Sequence>(action)) {
        const scope = frame.builder.scope();
        const loop = frame.loop();
        frame.begin(scope, loop);
        sequence(frame, rows, action);
        if (frame.stopped()) return;
        const block = frame.end();
        frame.emit(new Origin(row.node, roleWritten), new Scope(scope, block));
    } else if (is<Declaration | Store | Update>(action)) assign(frame, rows, row.node, action);
    else if (is<Evaluation>(action)) {
        frame.beginExpression();
        discard(frame, rows, action.expression);
        if (!frame.stopped()) frame.endExpression(new Origin(row.node, roleWritten));
    }
    else if (is<Return>(action)) returned(frame, rows, row.node, action);
    else if (is<Branch>(action)) branch(frame, rows, action);
    else if (is<Loop>(action)) iteration(frame, rows, row.node, action);
    else if (is<Throw>(action)) thrown(frame, rows, row.node, action);
    else if (is<Protect>(action)) guarded(frame, rows, row.node, action);
    else if (is<Break>(action)) jump(frame, row.node, true);
    else if (is<Continue>(action)) jump(frame, row.node, false);
    else throw new Error("Unknown typed statement");
}

function lowerBody(body: TypedBody, around: Surroundings, targets: Targets, constants: mut<Arena<Constant>>,
    reports: mut<Reports>): Body | null {
    const root = body.rows.statements.at(body.root);
    const group = root.action;
    if (!is<Sequence>(group)) throw new Error("Missing function block");
    let frame = new Frame(body, around, targets, constants, reports);
    if (!frame.admit(root.node)) return null;
    begin(frame, root.node);
    sequence(frame, body.rows, group);
    if (frame.stopped()) return null;
    if (body.fallsThrough) frame.emit(new Origin(root.node, roleClosing), new Leave(returnExit));
    return move(frame).finish();
}

// The arrows of a body and those inside of them. A contextual arrow can be typed after a later argument.
function gather(rows: TypedRows, found: mut<IdList<Node>>): void {
    for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
        const form = rows.expressions.at(new Id<TypedExpression>(i)).meaning;
        if (!is<ArrowValue>(form)) continue;
        found.append(form.arrow);
        for (let at = found.count() - 1; at > 0 && found.at(at - 1).position > form.arrow.position; at -= 1) {
            const later = found.at(at - 1);
            found.replace(at, later);
            found.replace(at - 1, form.arrow);
        }
        gather(rowAt(rows.arrows, form.body).rows, found);
    }
}

// The closures of a group while they are lowered.
class Group {
    private readonly first: uint32;
    readonly numbers: Numbers;
    private closures: List<LoweredClosure | null>;

    constructor(rows: TypedRows, first: uint32) {
        let found = new IdList<Node>();
        gather(rows, found);
        let numbers = new Numbers();
        let closures = createList<LoweredClosure | null>();
        for (let i: uint32 = 0; i < found.count(); i += 1) {
            numbers.add(found.at(i), first + i);
            appendRow<LoweredClosure | null>(closures, null);
        }
        this.first = first;
        this.numbers = move(numbers);
        this.closures = move(closures);
    }

    // False if the work is refused.
    inside(this: mut<Group>, rows: TypedRows, targets: Targets, constants: mut<Arena<Constant>>, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(new Id<TypedExpression>(i));
            const form = row.meaning;
            if (!is<ArrowValue>(form)) continue;
            const typed: borrow<TypedBody> = rowAt(rows.arrows, form.body);
            const body = lowerBody(typed, new Surroundings(this.numbers, enclosed(rows, form)), targets, constants, reports);
            if (body === null) return false;
            const position = this.numbers.at(form.arrow).position - this.first;
            const closure = new LoweredClosure(form.arrow, row.type, move(body));
            exchangeRow<LoweredClosure | null>(this.closures, position, move(closure));
            if (!this.inside(typed.rows, targets, constants, reports)) return false;
        }
        return true;
    }

    finish(this: mut<Group>): List<LoweredClosure> {
        let result = createList<LoweredClosure>();
        for (let i: uint32 = 0; i < rowCount(this.closures); i += 1) {
            const closure = exchangeRow<LoweredClosure | null>(this.closures, i, null);
            if (closure === null) throw new Error("Arrow without a body");
            appendRow(result, move(closure));
        }
        return move(result);
    }
}

// The first closure of the function gets the number `first`.
export function lower(body: TypedBody, first: uint32, targets: Targets, constants: mut<Arena<Constant>>,
    reports: mut<Reports>): Lowered | null {
    let group = new Group(body.rows, first);
    const outer = lowerBody(body, new Surroundings(group.numbers, createList<Enclosed>()), targets, constants, reports);
    if (outer === null || !group.inside(body.rows, targets, constants, reports)) return null;
    return new Lowered(move(outer), group.finish());
}
