import { Id } from "@base/identity/id";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { Block } from "../../tree/block.js";
import { IdList } from "@base/identity/list";
import { Edge, wayClosed, type EdgeWay, wayCompleted, wayFailed, wayLeft, wayNo, wayYes } from "@core/bodies/edge";
import {
    type ActionId,
    type Destination,
    Handler as Catch,
    Install,
    Lose,
    type Release,
    RunEnd,
    Select,
    Caller,
    EndRemaining,
    Finalizer,
    Possible,
    Replace,
    Shorten,
    type RouteId,
    type Start,
    type StartId,
    Suspend,
} from "@core/bodies/release";
import type { SlotId } from "@core/storage/slot";
import type { Verified } from "@core/bodies/verified";
import { ClosingBody, Normal, Raising, type Reason } from "@core/bodies/ways";
import { Call } from "@core/operations/call";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "@platform/core";
import { runtimeFailure } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicOptional, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual } from "../../tree/operator.js";
import { Assign, Evaluate, Handler, If, Protect, Raise, type Statement } from "../../tree/statement.js";
import { binary, type ExpressionId, integer, method0, reference, take, truth } from "../frame/expression.js";
import { Finalizers, Guard, type Passage, sameFailure, terminalReturn } from "./finalizer.js";
import { Endings } from "../releases/ending.js";
import { Flags } from "../releases/flags.js";
import { crosses } from "../frame/placement.js";
import type { Frame } from "../frame/frame.js";
import { infallible } from "../releases/handler.js";
import type { Plan } from "../slots/plan.js";
import { outstanding, release, throwsNative } from "../releases/release.js";
import type { Source } from "../frame/source.js";
import { typeOf1 } from "../types/typing.js";

// The alternatives of one site. A suspension selects its own close, including its outstanding child.
function departures(code: Verified, operation: OperationId, way: EdgeWay | null): IdList<Start> {
    let result = new IdList<Start>();
    const starts = code.starts(operation);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const id = code.at(starts, i);
        const site = code.start(id).site;
        if (way === null ? !is<Replace>(site) : !is<Edge>(site) || !site.way.same(way)) {
            continue;
        }
        if (is<Possible>(code.answer(id))) {
            result.append(id);
        }
    }
    return move(result);
}

function include(frame: mut<Frame>, block: Block): void {
    for (let i: uint32 = 0; i < block.count; i += 1) {
        const statement = frame.link.tree.statement(block, i);
        frame.statement(statement);
    }
}

function failing(reason: Reason): boolean {
    return is<Raising>(reason) || (is<ClosingBody>(reason) && reason.error !== null);
}

export class Scopes {
    private readonly source: borrow<Source, source>;
    private readonly plan: borrow<Plan, plan>;
    flags: origins<Flags, source | plan>;
    finalizers: Finalizers;
    closes: uint32;
    private handlers: IdList<OperationRow>;
    private bypass: Uint32Vector;
    private failure: OperationId | null;

    constructor(source: Source, plan: Plan) {
        this.source = source;
        this.plan = plan;
        this.flags = new Flags(source.code, plan.projection);
        this.handlers = new IdList<OperationRow>();
        this.bypass = new Uint32Vector(0xffff_ffff);
        this.failure = null;
        this.finalizers = new Finalizers();
        this.closes = 0;
    }

    catching(this: mut<Scopes>, id: OperationId): void {
        this.handlers.append(id);
        this.bypass.append(0);
    }

    caught(this: mut<Scopes>): Id<Binding> | null {
        this.handlers.pop();
        const name = this.bypass.pop();
        return name === 0 ? null : new Id<Binding>(name - 1);
    }

    // An end emitted in a native try can belong to an outer scope. Only
    // the checked destination may catch it. No synthetic finalizer or waiting id.
    private escapes(to: Destination): uint32 {
        let depth = this.handlers.count();
        while (depth !== 0) {
            const id = this.handlers.at(depth - 1);
            if (is<Catch>(to) && id.same(to.protect)) {
                break;
            }
            if (is<Finalizer>(to) && this.plan.outline.contains(id, this.source.code.waiting(to.waiting).protect)) {
                break;
            }
            depth -= 1;
        }
        return depth;
    }

    private pass(this: mut<Scopes>, frame: mut<Frame>, to: Destination): void {
        for (let i = this.escapes(to); i < this.handlers.count(); i += 1) {
            const at = this.bypass.at(i);
            const flag = at === 0 ? frame.link.tree.bindings.add(new Binding("leaving")) : new Id<Binding>(at - 1);
            if (at === 0) {
                this.bypass.replace(i, flag.position + 1);
            }
            const name = reference(frame.link.tree, flag);
            const yes = truth(frame.link.tree, true);
            frame.statement(new Assign(name, yes));
        }
    }

    open(this: mut<Scopes>, frame: mut<Frame>, protect: OperationId, ends: boolean, lasting: boolean): Guard {
        const code: borrow<Verified> = this.source.code;
        const rows = code.continuations(protect);
        let kinds: uint32 = 0;
        for (let i: uint32 = 0; i < rows.count; i += 1) {
            const waiting = code.waiting(code.at(rows, i));
            if (failing(waiting.reason)) {
                kinds += 1;
            }
        }
        const terminal =
            ends && kinds === 0 && rows.count === 1 && !frame.suspends() ? terminalReturn(code, protect) : null;
        const way = terminal === null && (ends || rows.count > 1) ? wayVariable(frame, lasting) : null;
        const error = ends && kinds !== 0 ? errorVariable(frame, lasting) : null;
        const guard = new Guard(protect, kinds, way, error, terminal);
        this.finalizers.open(guard);
        return guard;
    }

    private route(id: StartId): RouteId {
        const answer = this.source.code.answer(id);
        if (!is<Possible>(answer)) {
            throw new Error("Expected a possible departure");
        }
        return answer.route;
    }

    // Both the first departure and each resume name the next activation.
    private defer(this: mut<Scopes>, frame: mut<Frame>, route: RouteId, edge: Edge | null): Guard | null {
        const code: borrow<Verified> = this.source.code;
        const to = code.route(route).to;
        if (!is<Finalizer>(to)) {
            return null;
        }
        const arrival = code.arrival(route).waiting;
        if (arrival === null) {
            throw new Error("Expected a finalizer activation");
        }
        const waiting = code.waiting(arrival);
        const guard = this.finalizers.active(waiting.protect);
        const failed = failing(waiting.reason);
        this.finalizers.remember(guard, edge, arrival, failed);
        const way = guard.way;
        if (way !== null && (!failed || guard.kinds > 1 || code.continuations(waiting.protect).count > 1)) {
            const number = integer(frame.link.tree, arrival.position + 1);
            frame.statement(new Assign(way, number));
        }
        return guard;
    }

    resume(this: mut<Scopes>, frame: mut<Frame>, row: Passage): Guard | null {
        const code: borrow<Verified> = this.source.code;
        const route = code.waiting(row.waiting).resume;
        const first = code.route(route).first;
        this.actions(frame, first, null, null, row.fails);
        return this.defer(frame, route, row.edge);
    }

    // On a pending failure exactly one recorded arrival resumes. Independent
    // ifs would let Mojo see multiple takes of the same owner.
    failed(this: mut<Scopes>, frame: mut<Frame>, guard: Guard): void {
        const way = guard.way;
        let rest: Block | null = null;
        for (let i = this.finalizers.count(); i > 0; i -= 1) {
            const row = this.finalizers.row(i - 1);
            if (!row.protect.same(guard.protect) || !row.fails) {
                continue;
            }
            if (guard.kinds === 1) {
                this.resume(frame, row);
                return;
            }
            if (way === null) {
                throw new Error("Missing pending transfer");
            }
            frame.enter();
            this.resume(frame, row);
            const inside = frame.leave();
            const block = frame.link.tree.block(inside);
            if (rest === null) {
                rest = block;
                continue;
            }
            const number = integer(frame.link.tree, row.number);
            const test = binary(frame.link.tree, operatorEqual, way, number);
            frame.enter();
            frame.statement(new If(test, block, rest));
            const statements = frame.leave();
            rest = frame.link.tree.block(statements);
        }
        if (rest !== null) {
            include(frame, rest);
        }
    }

    // All checked starts, including distinct pending transfers through a
    // finalizer, must agree before a native conditional can disappear.
    singleWay(operation: OperationId): boolean | null {
        const code: borrow<Verified> = this.source.code;
        const starts = code.starts(operation);
        let selected: boolean | null = null;
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const id = code.at(starts, i);
            const site = code.start(id).site;
            if (!is<Edge>(site) || (!site.way.same(wayYes) && !site.way.same(wayNo))) {
                continue;
            }
            if (!is<Possible>(code.answer(id))) {
                continue;
            }
            const yes = site.way.same(wayYes);
            if (selected !== null && selected !== yes) {
                return null;
            }
            selected = yes;
        }
        return selected;
    }

    suspensions(operation: OperationId): IdList<Start> {
        const code: borrow<Verified> = this.source.code;
        const starts = code.starts(operation);
        let rows = new IdList<Start>();
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const id = code.at(starts, i);
            if (!is<Suspend>(code.start(id).site) || !is<Possible>(code.answer(id))) {
                continue;
            }
            rows.append(id);
        }
        if (rows.count() === 0) {
            throw new Error("Missing frame at suspension");
        }
        return move(rows);
    }

    // Only a real pause reclaims fields needed at another start. In a
    // finalizer choose the live set of the actual pending transfer.
    pausing(frame: mut<Frame>, rows: IdList<Start>): IdList<Statement> {
        frame.enter();
        let rest: Block | null = null;
        for (let i = rows.count(); i > 0; i -= 1) {
            const start = rows.at(i - 1);
            const discard = this.plan.homes.reclaim(this.source, start);
            if (rows.count() > 1) {
                frame.enter();
            }
            for (let j: uint32 = 0; j < discard.count(); j += 1) {
                const keeper = frame.trackedSpace(discard.at(j));
                if (keeper === null) {
                    throw new Error("Missing frame field for storage");
                }
                const empty = method0(frame.link.tree, keeper, "empty");
                frame.statement(new Evaluate(empty, true));
            }
            if (rows.count() > 1) {
                rest = this.branch(frame, start, rest, i === rows.count());
            }
        }
        if (rest !== null) {
            include(frame, rest);
        }
        return frame.leave();
    }

    closed(this: mut<Scopes>, frame: mut<Frame>, rows: IdList<Start>): Guard | null {
        // An infallible stop must not create a native rethrow past live owners.
        if (!this.source.running || this.source.handlers.closeFails(frame.current)) {
            this.closes += 1;
        }
        return this.follow(frame, rows, wayClosed, null);
    }

    // In a finalizer the saved waiting id identifies its parent and closing chain too.
    // Zero is the normal fallthrough. The other values are one past the waiting id.
    private branch(frame: mut<Frame>, id: StartId, rest: Block | null, last: boolean): Block | null {
        const inside = frame.leave();
        if (inside.count() === 0 && rest === null) {
            return null;
        }
        const block = frame.link.tree.block(inside);
        if (last) {
            return block;
        }
        const start = this.source.code.start(id);
        const waiting = start.waiting;
        if (waiting === null) {
            throw new Error("Missing finalizer context for alternative");
        }
        const row = this.source.code.waiting(waiting);
        const way = this.finalizers.active(row.protect).way;
        if (way === null) {
            throw new Error("Missing selector for finalizer");
        }
        const number = integer(frame.link.tree, is<Normal>(row.reason) ? 0 : waiting.position + 1);
        const test = binary(frame.link.tree, operatorEqual, way, number);
        frame.enter();
        frame.statement(new If(test, block, rest));
        const statements = frame.leave();
        return frame.link.tree.block(statements);
    }

    on(frame: mut<Frame>, operation: OperationId, way: EdgeWay): void {
        if (this.source.code.flags().count === 0) {
            return;
        }
        const rows = departures(this.source.code, operation, way);
        let rest: Block | null = null;
        for (let i = rows.count(); i > 0; i -= 1) {
            const id = rows.at(i - 1);
            if (rows.count() > 1) {
                frame.enter();
            }
            this.flags.apply(frame, id);
            if (rows.count() > 1) {
                rest = this.branch(frame, id, rest, i === rows.count());
            }
        }
        if (rest !== null) {
            include(frame, rest);
        }
    }

    completed(frame: mut<Frame>, operation: OperationId): void {
        this.on(frame, operation, wayCompleted);
    }

    // One native try per failing operation. No handler for an empty projection
    // unless the error also has to save the identity of a pending transfer.
    before(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        if (!this.source.fails(operation)) {
            if (!is<Call>(this.source.code.body.row(operation).operation)) {
                return;
            }
            const rows = this.shortened(operation);
            if (rows.count() === 0) {
                return;
            }
            this.close(frame);
            frame.flush();
            frame.beginHandler();
            this.failure = operation;
            return;
        }
        this.close(frame);
        const rows = departures(this.source.code, operation, wayFailed);
        for (let i: uint32 = 0; i < rows.count(); i += 1) {
            const id = rows.at(i);
            if (!this.plan.projection.matters(id)) {
                const route = this.route(id);
                const to = this.source.code.route(route).to;
                if (!is<Finalizer>(to)) {
                    continue;
                }
                const target = this.source.code.waiting(to.waiting).protect;
                if (this.source.code.continuations(target).count === 1) {
                    this.defer(frame, route, null);
                    continue;
                }
            }
            frame.flush();
            frame.beginHandler();
            this.failure = operation;
            return;
        }
    }

    protectedBody(): boolean {
        return this.handlers.count() !== 0;
    }

    close(this: mut<Scopes>, frame: mut<Frame>): void {
        const operation = this.failure;
        if (operation === null) {
            return;
        }
        this.failure = null;
        const body = frame.endHandler();
        if (body.count() === 0) {
            throw new Error("Expected a throwing statement");
        }
        const binding = frame.link.tree.bindings.add(new Binding("failure"));
        frame.enter();
        if (this.source.fails(operation)) {
            const rows = departures(this.source.code, operation, wayFailed);
            this.follow(frame, rows, wayFailed, null);
        } else {
            this.shortFailure(frame, operation);
        }
        const error = reference(frame.link.tree, binding);
        const raised = take(frame.link.tree, error);
        frame.statement(new Raise(raised));
        const rest = frame.leave();
        const handler = new Handler(binding, frame.link.tree.block(rest));
        const block = frame.link.tree.block(body);
        frame.statement(new Protect(block, handler, null));
    }

    // A collection helper drains its detached interval and completes the
    // installation before returning or raising. The failure is an action edge.
    private shortened(operation: OperationId): IdList<Start> {
        const starts = this.source.code.starts(operation);
        let rows = new IdList<Start>();
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const id = this.source.code.at(starts, i);
            if (!is<Shorten>(this.source.code.start(id).site)) {
                continue;
            }
            const answer = this.source.code.answer(id);
            if (!is<Possible>(answer)) {
                continue;
            }
            const action = this.source.code.route(answer.route).first;
            if (action !== null && this.plan.projection.fails(action)) {
                rows.append(id);
            }
        }
        return move(rows);
    }

    private shortFailure(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        const rows = this.shortened(operation);
        let rest: Block | null = null;
        for (let i = rows.count(); i > 0; i -= 1) {
            const id = rows.at(i - 1);
            const action = this.source.code.route(this.route(id)).first;
            if (action === null) {
                throw new Error("Missing collection end");
            }
            const row = this.source.code.action(action);
            const failure = row.failure;
            if (!is<EndRemaining>(row.work) || !is<Possible>(failure)) {
                throw new Error("Expected a failed collection end");
            }
            if (rows.count() > 1) {
                frame.enter();
            }
            this.flags.apply(frame, id);
            this.flags.apply(frame, action);
            const first = this.source.code.route(failure.route).first;
            this.actions(frame, first, null, null, true);
            this.defer(frame, failure.route, null);
            if (rows.count() > 1) {
                rest = this.branch(frame, id, rest, i === rows.count());
            }
        }
        if (rest !== null) {
            include(frame, rest);
        }
    }

    // Projection can retain a field end even when its type needs no
    // generated destructor. Only a retained end makes the place vacant.
    endsOld(operation: OperationId): boolean {
        const rows = departures(this.source.code, operation, null);
        for (let i: uint32 = 0; i < rows.count(); i += 1) {
            const route = this.route(rows.at(i));
            if (this.beforeInstall(this.source.code.route(route).first)) {
                return true;
            }
        }
        return false;
    }

    private beforeInstall(first: ActionId | null): boolean {
        let current = first;
        while (current !== null) {
            const id: ActionId = current;
            const row = this.source.code.action(id);
            current = row.then;
            const work = row.work;
            if (is<Install>(work)) {
                return false;
            }
            if (!this.plan.projection.work(id)) {
                continue;
            }
            if (is<RunEnd>(work)) {
                return true;
            }
            if (is<Select>(work) && (this.beforeInstall(work.yes) || this.beforeInstall(work.no))) {
                return true;
            }
        }
        return false;
    }

    replace(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId, store: Id<Statement> | null): void {
        const rows = departures(this.source.code, operation, null);
        this.follow(frame, rows, null, store);
    }

    end(this: mut<Scopes>, frame: mut<Frame>, last: OperationId): boolean {
        this.close(frame);
        const rows = departures(this.source.code, last, wayCompleted);
        this.follow(frame, rows, wayCompleted, null);
        for (let i: uint32 = 0; i < rows.count(); i += 1) {
            if (is<Caller>(this.source.code.route(this.route(rows.at(i))).to)) {
                return true;
            }
        }
        return false;
    }

    leaving(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): Guard | null {
        this.close(frame);
        const rows = departures(this.source.code, operation, wayLeft);
        return this.follow(frame, rows, wayLeft, null);
    }

    // Each start runs only its own actions. The source exit determines the
    // enclosing native jump. The arrival determines the receiving activation.
    private follow(
        this: mut<Scopes>,
        frame: mut<Frame>,
        rows: IdList<Start>,
        way: EdgeWay | null,
        store: Id<Statement> | null,
    ): Guard | null {
        let guard: Guard | null = null;
        let rest: Block | null = null;
        const closing = way !== null && way.same(wayClosed);
        const completed = way !== null && way.same(wayCompleted);
        for (let i = rows.count(); i > 0; i -= 1) {
            const start = rows.at(i - 1);
            const saved = closing ? this.source.code.frame(start) : null;
            const id = saved === null ? start : saved.close;
            const route = this.route(id);
            const first = this.source.code.route(route).first;
            const site = this.source.code.start(id).site;
            if (first !== null && (completed || (way !== null && way.same(wayLeft)))) {
                frame.settled();
            }
            if (rows.count() > 1) {
                frame.enter();
            }
            if (!completed) {
                this.flags.apply(frame, id);
            }
            const failed = failing(this.source.code.route(route).reason);
            this.actions(frame, first, saved === null ? null : saved.outstanding, store, failed);
            if (way !== null && !completed && is<Edge>(site)) {
                guard = this.defer(frame, route, way.same(wayFailed) ? null : site);
            }
            if (rows.count() > 1) {
                rest = this.branch(frame, start, rest, i === rows.count());
            }
        }
        if (rest !== null) {
            include(frame, rest);
        }
        return guard;
    }

    actions(
        this: mut<Scopes>,
        frame: mut<Frame>,
        first: ActionId | null,
        child: SlotId | null,
        store: Id<Statement> | null,
        failed: boolean,
    ): void {
        let current = first;
        let pending = child;
        while (current !== null) {
            const id: ActionId = current;
            if (pending === null && frame.delivery === null && this.plan.projection.fails(id)) {
                const failure = this.common(id);
                if (failure !== null) {
                    return this.sequence(frame, id, failure);
                }
            }
            const action = this.source.code.action(id);
            const work = action.work;
            current = action.then;
            if (is<RunEnd>(work) && this.plan.projection.work(id)) {
                const step = this.source.code.release(work.step);
                if (outstanding(this.source, step, pending) || this.plan.variables.unusedEnd(this.source, step)) {
                    this.flags.apply(frame, id);
                } else if (crosses(frame, this.source, step, id, failed)) {
                    return;
                } else {
                    this.run(frame, id, step, store);
                }
                pending = null;
            } else if (is<Lose>(work) && this.plan.projection.work(id)) {
                this.run(frame, id, work, store);
            } else if (is<Install>(work)) {
                if (store !== null) {
                    frame.include(store);
                }
                this.flags.apply(frame, id);
            } else if (is<Select>(work) && this.plan.projection.work(id)) {
                const test = this.flags.value(work.flag);
                frame.enter();
                this.flags.apply(frame, id);
                this.actions(frame, work.yes, pending, store, failed);
                const yes = frame.leave();
                frame.enter();
                this.flags.apply(frame, id);
                this.actions(frame, work.no, pending, store, failed);
                const no = frame.leave();
                const firstBlock = frame.link.tree.block(yes);
                const secondBlock = frame.link.tree.block(no);
                frame.statement(new If(test, firstBlock, secondBlock));
            } else {
                this.flags.apply(frame, id);
            }
        }
    }

    // The failed edge of every end must have exactly the same remaining
    // actions as the normal edge. The last error wins at one destination.
    private common(first: ActionId): RouteId | null {
        const code: borrow<Verified> = this.source.code;
        let current: ActionId | null = first;
        let failure: RouteId | null = null;
        let joined = false;
        while (current !== null) {
            const id: ActionId = current;
            const action = code.action(id);
            current = action.then;
            if (!this.plan.projection.work(id)) {
                continue;
            }
            if (!is<RunEnd>(action.work)) {
                return null;
            }
            const answer = action.failure;
            if (!is<Possible>(answer)) {
                continue;
            }
            const rest = code.route(answer.route).first;
            if (current === null ? rest !== null : rest === null || !current.same(rest)) {
                return null;
            }
            if (failure !== null && !sameFailure(code, failure, answer.route)) {
                return null;
            }
            failure = answer.route;
            if (current !== null) {
                joined = true;
            }
        }
        return joined ? failure : null;
    }

    private sequence(this: mut<Scopes>, frame: mut<Frame>, first: ActionId, failure: RouteId): void {
        let endings = new Endings();
        let current: ActionId | null = first;
        while (current !== null) {
            const id: ActionId = current;
            const action = this.source.code.action(id);
            current = action.then;
            const work = action.work;
            frame.enter();
            let throws = false;
            if (is<RunEnd>(work) && this.plan.projection.work(id)) {
                const step = this.source.code.release(work.step);
                if (this.plan.variables.unusedEnd(this.source, step)) {
                    this.flags.apply(frame, id);
                } else if (is<Possible>(action.failure)) {
                    throws = throwsNative(this.source, step);
                    release(frame, this.source, this.flags, id, step);
                } else {
                    this.run(frame, id, step, null);
                }
            } else {
                this.flags.apply(frame, id);
            }
            const emitted = frame.leave();
            for (let i: uint32 = 0; i < emitted.count(); i += 1) {
                endings.include(emitted.at(i), throws && i + 1 === emitted.count());
            }
        }
        frame.enter();
        const to = this.source.code.route(failure).to;
        this.pass(frame, to);
        this.defer(frame, failure, null);
        const passing = frame.leave();
        const rows = endings.routed(frame.link, passing);
        for (let i: uint32 = 0; i < rows.count(); i += 1) {
            frame.include(rows.at(i));
        }
    }

    // A failed end follows its own suffix. It may lose a pending result before the handler.
    private run(
        this: mut<Scopes>,
        frame: mut<Frame>,
        id: ActionId,
        step: Release | Lose,
        store: Id<Statement> | null,
    ): void {
        const failure = this.source.code.action(id).failure;
        const route = is<Possible>(failure) ? this.source.code.route(failure.route) : null;
        if (!throwsNative(this.source, step)) {
            return release(frame, this.source, this.flags, id, step);
        }
        if (route === null) {
            frame.enter();
            release(frame, this.source, this.flags, id, step);
            const inside = frame.leave();
            return infallible(frame, inside);
        }
        if (route.first === null && !is<Finalizer>(route.to) && this.escapes(route.to) === this.handlers.count()) {
            return release(frame, this.source, this.flags, id, step);
        }
        frame.enter();
        release(frame, this.source, this.flags, id, step);
        const body = frame.leave();
        const binding = frame.link.tree.bindings.add(new Binding("failure"));
        frame.enter();
        this.actions(frame, route.first, null, store, true);
        this.pass(frame, route.to);
        if (is<Possible>(failure)) {
            this.defer(frame, failure.route, null);
        }
        const error = reference(frame.link.tree, binding);
        const raised = take(frame.link.tree, error);
        frame.statement(new Raise(raised));
        const rest = frame.leave();
        const handler = new Handler(binding, frame.link.tree.block(rest));
        const block = frame.link.tree.block(body);
        frame.statement(new Protect(block, handler, null));
    }
}

// The variable for the number of the way that waits, as a field if it has to be there after a point.
function wayVariable(frame: mut<Frame>, lasting: boolean): ExpressionId {
    const type = frame.link.plain(intrinsicUInt32);
    const none = integer(frame.link.tree, 0);
    const field = lasting ? frame.field("way", type, none) : null;
    const way = frame.link.tree.bindings.add(new Binding("way"));
    return field ?? reference(frame.link.tree, way);
}

function errorVariable(frame: mut<Frame>, lasting: boolean): ExpressionId {
    const failed = frame.link.runtimeType(runtimeFailure);
    const type = typeOf1(frame.link, intrinsicOptional, failed);
    const none = frame.link.tree.expressions.add(absent);
    const field = lasting ? frame.field("error", type, none) : null;
    const row = frame.link.tree.bindings.add(new Binding("error"));
    return field ?? reference(frame.link.tree, row);
}
