import type { IdList } from "@base/identity/list";
import { Edge, type EdgeWay, wayCompleted, wayFailed, wayLeft } from "@core/bodies/edge";
import type { Verified } from "@core/bodies/verified";
import { Caller, Finalizer, Possible, Raising, Replace, type RouteId, type StartId, Suspend } from "@core/bodies/ways";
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
import { actions } from "../releases/release.js";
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

    open(this: mut<Scopes>, frame: mut<Frame>, protect: OperationId, depth: uint32, ends: boolean, lasting: boolean): Guard {
        const code: borrow<Verified> = this.source.code;
        const rows = code.continuations(protect);
        let kinds: uint32 = 0;
        for (let i: uint32 = 0; i < rows.count; i += 1) {
            const waiting = code.waiting(code.at(rows, i));
            if (is<Raising>(waiting.reason)) kinds += 1;
        }
        const way = ends ? wayVariable(frame, lasting) : null;
        const error = ends && kinds !== 0 ? errorVariable(frame, lasting) : null;
        const guard = new Guard(protect, depth, kinds, way, error);
        this.finalizers.open(guard);
        return guard;
    }

    private route(id: StartId): RouteId {
        const answer = this.source.code.answer(id);
        if (!is<Possible>(answer)) throw new Error("Expected a possible departure");
        return answer.route;
    }

    // Save the continuation selected at this departure. Normal completion falls through.
    private defer(this: mut<Scopes>, frame: mut<Frame>, id: StartId, failed: boolean): Guard | null {
        const code: borrow<Verified> = this.source.code;
        const edge = code.start(id).site;
        const to = code.route(this.route(id)).to;
        if (!is<Finalizer>(to)) return null;
        const guard = this.finalizers.around();
        if (!is<Edge>(edge) || guard === null || !guard.protect.same(code.waiting(to.waiting).protect)) {
            throw new Error("Expected the selected finalizer");
        }
        this.finalizers.remember(guard, edge, to.waiting, failed);
        const way = guard.way;
        if (way !== null && (!failed || guard.kinds > 1)) {
            const number = integer(frame.link.tree, to.waiting.position + 1);
            frame.statement(new Assign(way, number));
        }
        return guard;
    }

    waits(this: mut<Scopes>, frame: mut<Frame>, guard: Guard, operation: OperationId): void {
        const id = point(this.source.code, operation, wayLeft);
        if (id === null) throw new Error("Missing leaving start");
        const chosen = this.defer(frame, id, false);
        if (chosen === null || !chosen.protect.same(guard.protect)) throw new Error("Missing waiting activation");
    }

    resume(frame: mut<Frame>, row: Passage): void {
        const code: borrow<Verified> = this.source.code;
        const route = code.route(code.waiting(row.waiting).resume);
        actions(frame, this.source, this.flags, route.first, null);
    }

    failed(frame: mut<Frame>, guard: Guard): void {
        const way = guard.way;
        for (let i: uint32 = 0; i < this.finalizers.count(); i += 1) {
            const row = this.finalizers.row(i);
            if (!row.protect.same(guard.protect) || !row.fails) continue;
            if (guard.kinds === 1) return this.resume(frame, row);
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
            actions(frame, this.source, this.flags, route.first, saved.outstanding);
            return this.defer(frame, closed, false);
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
                this.defer(frame, id, true);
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
        actions(frame, this.source, this.flags, route.first, null);
        this.defer(frame, id, true);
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

    previous(frame: mut<Frame>, id: StartId): IdList<Statement> {
        frame.enter();
        this.flags.apply(frame, id);
        actions(frame, this.source, this.flags, this.source.code.route(this.route(id)).first, null);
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
            actions(frame, this.source, this.flags, first, null);
        }
        return is<Caller>(route.to);
    }

    leaving(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        this.close(frame);
        const id = point(this.source.code, operation, wayLeft);
        if (id === null) return;
        this.flags.apply(frame, id);
        const route = this.source.code.route(this.route(id));
        if (route.first !== null) {
            frame.settled();
            actions(frame, this.source, this.flags, route.first, null);
        }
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
