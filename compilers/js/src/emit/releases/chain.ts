import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Slot } from "@core/storage/slot";
import {
    type Action,
    type Closing,
    type Waiting,
    type ActionId,
    CallerError,
    Closer,
    type Destination,
    Finalizer,
    Handler,
    Possible,
    type RouteId,
    RunEnd,
    type StartId,
} from "@core/bodies/release";
import { ClosingBody, Raising } from "@core/bodies/ways";
import type { Verified } from "@core/bodies/verified";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { Assign } from "../../tree/expression.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Caught, Evaluate, If, Protect, Raise, type Statement, Variable } from "../../tree/statement.js";
import { type ExpressionId, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Routes } from "./routes.js";

function equal<Row>(left: Id<Row> | null, right: Id<Row> | null): boolean {
    return left === null ? right === null : right !== null && left.same(right);
}

// Compare the jump and the error it carries, even when neither path has other work.
function destination(a: Destination, b: Destination): boolean {
    if (is<CallerError>(a) && is<CallerError>(b)) {
        return a.error.same(b.error);
    }
    if (is<Handler>(a) && is<Handler>(b)) {
        return a.protect.same(b.protect) && a.error.same(b.error);
    }
    if (is<Finalizer>(a) && is<Finalizer>(b)) {
        return a.waiting.same(b.waiting);
    }
    if (is<Closer>(a) && is<Closer>(b)) {
        return equal<Slot>(a.error, b.error);
    }
    return false;
}

function agrees(code: Verified, left: RouteId, right: RouteId): boolean {
    const a = code.route(left);
    const b = code.route(right);
    const x = a.reason;
    const y = b.reason;
    if (is<Raising>(x) && is<Raising>(y)) {
        if (!x.error.same(y.error)) {
            return false;
        }
    } else if (is<ClosingBody>(x) && is<ClosingBody>(y)) {
        if (!equal<Slot>(x.error, y.error)) {
            return false;
        }
    } else {
        return false;
    }
    const l = code.arrival(left);
    const r = code.arrival(right);
    return equal<Waiting>(l.waiting, r.waiting) && equal<Closing>(l.closing, r.closing) && destination(a.to, b.to);
}

// The failure must owe exactly the rest of this interval here. The outer
// intervals still run in their own native finally clauses.
function sameCut(code: Verified, start: StartId, action: ActionId, after: ActionId | null): boolean {
    const row = code.action(action);
    const exits = code.exits(start);
    let seen = false;
    for (let i: uint32 = 0; i < exits.count; i += 1) {
        const exit = code.exit(code.at(exits, i));
        if (!exit.scope.same(row.scope) || equal<Action>(exit.first, exit.after)) {
            continue;
        }
        if (seen || !equal<Action>(exit.first, row.then) || !equal<Action>(exit.after, after)) {
            return false;
        }
        seen = true;
    }
    return seen || equal<Action>(row.then, after);
}

// Find the straight suffix in one pass. A different suffix, a split or
// an iterator collision must keep its own checked escape.
export function common(routes: Routes, first: ActionId | null, after: ActionId | null): ActionId | null {
    const code: borrow<Verified> = routes.flags.source.code;
    let head: ActionId | null = null;
    let failure: RouteId | null = null;
    for (let id = first; id !== null; id = code.action(id).then) {
        if (after !== null && id.same(after)) {
            break;
        }
        const row = code.action(id);
        const work = row.work;
        if (!is<RunEnd>(work) || routes.flags.source.expanded(code.release(work.step).place)) {
            head = null;
            failure = null;
            continue;
        }
        if (!routes.flags.projection.fails(id)) {
            continue;
        }
        const start = routes.failure(id);
        const answer = code.answer(start);
        if (
            !is<Possible>(answer) ||
            !equal<Action>(code.route(answer.route).first, row.then) ||
            !sameCut(code, start, id, after)
        ) {
            head = null;
            failure = null;
            continue;
        }
        if (failure === null || !agrees(code, failure, answer.route)) {
            head = id;
            failure = answer.route;
        }
    }
    if (head === null || equal<Action>(code.action(head).then, after)) {
        return null;
    }
    return head;
}

function set(frame: mut<Frame>, place: ExpressionId, value: ExpressionId): void {
    const next = frame.link.tree.expressions.add(new Assign(place, value));
    frame.statement(new Evaluate(next));
}

// A thrown undefined is still an error. Keep the two locals in this
// activation of the interval and overwrite them only in its catches.
export class Chain implements ImplicitlyCopyable {
    private readonly failed: ExpressionId;
    private readonly error: ExpressionId;

    constructor(frame: mut<Frame>, rows: mut<IdList<Statement>>) {
        const failed = frame.link.tree.bindings.add(new Binding("failed"));
        const error = frame.link.tree.bindings.add(new Binding("lastError"));
        const no = frame.link.tree.expressions.add(new TruthLiteral(false));
        rows.append(frame.link.tree.addStatement(new Variable(failed, no)));
        rows.append(frame.link.tree.addStatement(new Variable(error, null)));
        this.failed = reference(frame.link.tree, failed);
        this.error = reference(frame.link.tree, error);
    }

    guard(frame: mut<Frame>, routes: Routes, id: ActionId, work: Statement): Statement {
        const start = routes.failure(id);
        const caught = frame.link.tree.bindings.add(new Binding("failure"));
        let inside = new IdList<Statement>();
        inside.append(frame.link.tree.addStatement(work));
        const body = frame.link.tree.block(inside);
        frame.enter();
        routes.select(frame, start);
        routes.flags.apply(frame, start);
        const error = reference(frame.link.tree, caught);
        set(frame, this.error, error);
        const yes = frame.link.tree.expressions.add(new TruthLiteral(true));
        set(frame, this.failed, yes);
        const handler = frame.leave();
        const block = frame.link.tree.block(handler);
        return new Protect(body, new Caught(caught, block, null));
    }

    finish(frame: mut<Frame>): Statement {
        let raise = new IdList<Statement>();
        raise.append(frame.link.tree.addStatement(new Raise(this.error)));
        return new If(this.failed, frame.link.tree.block(raise), null);
    }
}
