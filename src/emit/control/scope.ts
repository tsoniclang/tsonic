import type { IdList } from "@base/identity/list";
import { Edge, type EdgeWay, wayCompleted, wayFailed, wayLeft } from "@core/bodies/edge";
import { type ActionId, Lose, type Release, RunEnd, Select, Caller, Finalizer, Possible, Replace,
    type Route, type RouteId, type StartId, Suspend } from "@core/bodies/release";
import type { SlotId } from "@core/storage/slot";
import type { Verified } from "@core/bodies/verified";
import { Raising } from "@core/bodies/ways";
import type { OperationId } from "@core/operations/operation";
import { type borrow, Error, is, type mut, type origins, type uint32 } from "@platform/core";
import { runtimeFailure } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicOptional, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual } from "../../tree/operator.js";
import { Assign, Handler, If, Protect, Raise, type Statement } from "../../tree/statement.js";
import { binary, type ExpressionId, integer, reference, take } from "../frame/expression.js";
import { Finalizers, Guard, type Passage } from "./finalizer.js";
import { Flags } from "../releases/flags.js";
import type { Frame } from "../frame/frame.js";
import { hoisted } from "../releases/handler.js";
import type { Plan } from "../slots/plan.js";
import { outstanding, release, throwsNative } from "../releases/release.js";
import type { Source } from "../frame/source.js";
import { typeOf1 } from "../types/typing.js";

function point(code: Verified, operation: OperationId, way: EdgeWay): StartId | null {
    const starts = code.starts(operation);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const id = code.at(starts, i);
        const site = code.start(id).site;
        if (!is<Edge>(site) || !site.way.same(way)) continue;
        if (is<Possible>(code.answer(id))) return id;
    }
    return null;
}

export class Scopes {
    private readonly source: borrow<Source, source>;
    private readonly plan: borrow<Plan, plan>;
    flags: origins<Flags, source | plan>;
    finalizers: Finalizers;
    private failure: StartId | null;
    private first: uint32;

    constructor(source: Source, plan: Plan) {
        this.source = source;
        this.plan = plan;
        this.flags = new Flags(source.code, plan.projection);
        this.failure = null;
        this.first = 0;
        this.finalizers = new Finalizers();
    }

    open(this: mut<Scopes>, frame: mut<Frame>, protect: OperationId, ends: boolean, lasting: boolean): Guard {
        const code: borrow<Verified> = this.source.code;
        const rows = code.continuations(protect);
        let kinds: uint32 = 0;
        for (let i: uint32 = 0; i < rows.count; i += 1) {
            const waiting = code.waiting(code.at(rows, i));
            if (is<Raising>(waiting.reason)) kinds += 1;
        }
        const way = ends ? wayVariable(frame, lasting) : null;
        const error = ends && kinds !== 0 ? errorVariable(frame, lasting) : null;
        const guard = new Guard(protect, kinds, way, error);
        this.finalizers.open(guard);
        return guard;
    }

    private route(id: StartId): RouteId {
        const answer = this.source.code.answer(id);
        if (!is<Possible>(answer)) throw new Error("Expected a possible departure");
        return answer.route;
    }

    // Both the first departure and each resume name the next activation.
    private defer(this: mut<Scopes>, frame: mut<Frame>, route: Route, edge: Edge | null): Guard | null {
        const to = route.to;
        if (!is<Finalizer>(to)) return null;
        const waiting = this.source.code.waiting(to.waiting);
        const guard = this.finalizers.active(waiting.protect);
        const failed = is<Raising>(waiting.reason);
        this.finalizers.remember(guard, edge, to.waiting, failed);
        const way = guard.way;
        if (way !== null && (!failed || guard.kinds > 1)) {
            const number = integer(frame.link.tree, to.waiting.position + 1);
            frame.statement(new Assign(way, number));
        }
        return guard;
    }

    resume(this: mut<Scopes>, frame: mut<Frame>, row: Passage): Guard | null {
        const code: borrow<Verified> = this.source.code;
        const route = code.route(code.waiting(row.waiting).resume);
        this.actions(frame, route.first, null);
        return this.defer(frame, route, row.edge);
    }

    failed(this: mut<Scopes>, frame: mut<Frame>, guard: Guard): void {
        const way = guard.way;
        for (let i: uint32 = 0; i < this.finalizers.count(); i += 1) {
            const row = this.finalizers.row(i);
            if (!row.protect.same(guard.protect) || !row.fails) continue;
            if (guard.kinds === 1) { this.resume(frame, row); return; }
            if (way === null) throw new Error("Missing pending transfer");
            frame.enter();
            this.resume(frame, row);
            const inside = frame.leave();
            if (inside.count() === 0) continue;
            const number = integer(frame.link.tree, row.number);
            const test = binary(frame.link.tree, operatorEqual, way, number);
            const block = frame.link.tree.block(inside);
            frame.statement(new If(test, block, null));
        }
    }

    closed(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): Guard | null {
        const code: borrow<Verified> = this.source.code;
        const starts = code.starts(operation);
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const id = code.at(starts, i);
            if (!is<Suspend>(code.start(id).site) || !is<Possible>(code.answer(id))) continue;
            const saved = code.frame(id);
            const closed = saved.close;
            this.flags.apply(frame, closed);
            const route = code.route(this.route(closed));
            const edge = code.start(closed).site;
            if (!is<Edge>(edge)) throw new Error("Expected a close edge");
            this.actions(frame, route.first, saved.outstanding);
            return this.defer(frame, route, edge);
        }
        throw new Error("Missing frame at suspension");
    }

    // Delimit a native try by the exact start. Never merge handlers by their lists of ends.
    before(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        if (!this.source.fails(operation)) return;
        this.close(frame);
        const id = point(this.source.code, operation, wayFailed);
        if (id === null) return;
        const route = this.source.code.route(this.route(id));
        if (route.first === null && this.plan.projection.changes(id).count() === 0) {
            if (!is<Finalizer>(route.to)) return;
            const guard = this.finalizers.around();
            if (guard !== null && guard.kinds <= 1) {
                this.defer(frame, route, null);
                return;
            }
        }
        frame.flush();
        this.first = frame.written();
        this.failure = id;
    }

    close(this: mut<Scopes>, frame: mut<Frame>): void {
        const id = this.failure;
        if (id === null) return;
        this.failure = null;
        frame.flush();
        const inside = frame.cut(this.first);
        if (inside.count() === 0) throw new Error("Expected a throwing statement");
        const body = hoisted(frame, inside);
        const route = this.source.code.route(this.route(id));
        const binding = frame.link.tree.bindings.add(new Binding("failure"));
        frame.enter();
        this.flags.apply(frame, id);
        this.actions(frame, route.first, null);
        this.defer(frame, route, null);
        const error = reference(frame.link.tree, binding);
        const raised = take(frame.link.tree, error);
        frame.statement(new Raise(raised));
        const rest = frame.leave();
        const handler = new Handler(binding, frame.link.tree.block(rest));
        const block = frame.link.tree.block(body);
        frame.statement(new Protect(block, handler, null));
    }

    replacement(operation: OperationId): StartId | null {
        const code: borrow<Verified> = this.source.code;
        const starts = code.starts(operation);
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const id = code.at(starts, i);
            if (is<Replace>(code.start(id).site) && is<Possible>(code.answer(id))) return id;
        }
        return null;
    }

    throws(id: StartId): boolean {
        const first = this.source.code.route(this.route(id)).first;
        return first !== null && this.plan.projection.fails(first);
    }

    previous(this: mut<Scopes>, frame: mut<Frame>, id: StartId): IdList<Statement> {
        frame.enter();
        this.flags.apply(frame, id);
        const first = this.source.code.route(this.route(id)).first;
        this.actions(frame, first, null);
        return frame.leave();
    }

    end(this: mut<Scopes>, frame: mut<Frame>, last: OperationId): boolean {
        this.close(frame);
        const id = point(this.source.code, last, wayCompleted);
        if (id === null) return false;
        const route = this.source.code.route(this.route(id));
        const first = route.first;
        if (first !== null) {
            frame.settled();
            this.actions(frame, first, null);
        }
        return is<Caller>(route.to);
    }

    leaving(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): Guard | null {
        this.close(frame);
        const id = point(this.source.code, operation, wayLeft);
        if (id === null) return null;
        this.flags.apply(frame, id);
        const route = this.source.code.route(this.route(id));
        if (route.first !== null) {
            frame.settled();
            this.actions(frame, route.first, null);
        }
        const edge = this.source.code.start(id).site;
        if (!is<Edge>(edge)) throw new Error("Expected a leaving edge");
        return this.defer(frame, route, edge);
    }

    private actions(this: mut<Scopes>, frame: mut<Frame>, first: ActionId | null, child: SlotId | null): void {
        let current = first;
        let pending = child;
        while (current !== null) {
            const id: ActionId = current;
            const action = this.source.code.action(id);
            const work = action.work;
            current = action.then;
            if (is<RunEnd>(work) && this.plan.projection.work(id)) {
                const step = this.source.code.release(work.step);
                if (outstanding(this.source, step, pending)) this.flags.apply(frame, id);
                else this.run(frame, id, step);
                pending = null;
            } else if (is<Lose>(work) && this.plan.projection.work(id)) {
                this.run(frame, id, work);
            } else if (is<Select>(work) && this.plan.projection.work(id)) {
                const test = this.flags.value(work.flag);
                frame.enter();
                this.flags.apply(frame, id);
                this.actions(frame, work.yes, pending);
                const yes = frame.leave();
                frame.enter();
                this.flags.apply(frame, id);
                this.actions(frame, work.no, pending);
                const no = frame.leave();
                const firstBlock = frame.link.tree.block(yes);
                const secondBlock = frame.link.tree.block(no);
                frame.statement(new If(test, firstBlock, secondBlock));
            } else this.flags.apply(frame, id);
        }
    }

    // A failed end follows its own suffix. It may lose a pending result before the handler.
    private run(this: mut<Scopes>, frame: mut<Frame>, id: ActionId, step: Release | Lose): void {
        const failure = this.source.code.action(id).failure;
        const route = is<Possible>(failure) ? this.source.code.route(failure.route) : null;
        if (route === null || (route.first === null && !is<Finalizer>(route.to)) || !throwsNative(this.source, step)) {
            return release(frame, this.source, this.flags, id, step);
        }
        frame.enter();
        release(frame, this.source, this.flags, id, step);
        const body = frame.leave();
        const binding = frame.link.tree.bindings.add(new Binding("failure"));
        frame.enter();
        this.actions(frame, route.first, null);
        this.defer(frame, route, null);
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
