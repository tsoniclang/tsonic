import type { Arena } from "../base/arena.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import { Choose, Loop as Repeat, Scope } from "../core/control.js";
import { Origin, roleClosing, roleCondition, roleResult, roleWritten } from "../core/origin.js";
import type { Operand } from "../core/place.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, move, type mut, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { TypedBody, TypedRows } from "../typing/body.js";
import type { ExpressionId } from "../typing/expressions.js";
import { Branch, Break, Continue, Declaration, Evaluation, Loop, Return, Sequence, type StatementId, Store,
    Update } from "../typing/statements.js";
import { begin, complete } from "./construction.js";
import { assign } from "./assignment.js";
import { predicate } from "./conditions.js";
import { discard, expression, granted } from "./expressions.js";
import { Frame, type Targets } from "./frame.js";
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
    complete(frame, origin);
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
    else if (is<Break>(action)) jump(frame, row.node, true);
    else if (is<Continue>(action)) jump(frame, row.node, false);
    else throw new Error("Unknown typed statement");
}

export function lower(body: TypedBody, targets: Targets, constants: mut<Arena<Constant>>,
    reports: mut<Reports>): Body | null {
    const root = body.rows.statements.at(body.root);
    const group = root.action;
    if (!is<Sequence>(group)) throw new Error("Missing function block");
    let frame = new Frame(body, targets, constants, reports);
    if (!frame.admit(root.node)) return null;
    begin(frame, root.node);
    sequence(frame, body.rows, group);
    if (frame.stopped()) return null;
    if (body.fallsThrough) complete(frame, new Origin(root.node, roleClosing));
    return move(frame).finish();
}
