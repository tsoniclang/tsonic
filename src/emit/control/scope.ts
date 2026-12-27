import type { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { IdList } from "@base/identity/list";
import { Edge, type EdgeWay, wayClosed, wayCompleted, wayFailed, wayLeft } from "@core/bodies/edge";
import { Install, type ActionId } from "@core/bodies/release";
import { Empty, Finalizer, Possible, Replace, ResumeWaiting, type RouteId, type StartId, type WaitingId } from "@core/bodies/ways";
import type { ScopeId } from "@core/storage/marks";
import { Start, Yield } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import { type borrow, Error, is, type mut, type origins, type uint32 } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { operatorEqual } from "../../tree/operator.js";
import { If, type Statement, Variable } from "../../tree/statement.js";
import { binary, integer, reference } from "../frame/expression.js";
import { Flags } from "../releases/flags.js";
import type { Frame } from "../frame/frame.js";
import type { Region } from "@program/targets/control/regions";
import type { Projection } from "@program/targets/control/releases";
import { actions } from "../releases/tails.js";
import { assign } from "../slots/result.js";
import type { Source } from "../frame/source.js";
import { needsCase, Open, protect } from "../releases/handler.js";

// JavaScript carries the pending transfer through finally. Select only
// the supplied work of the scopes that this start actually crosses.
export class Scopes {
    private readonly source: borrow<Source, source>;
    private readonly projection: borrow<Projection, projection>;
    flags: origins<Flags, source | projection>;
    private open: List<Open>;
    private pending: Uint32Vector;
    private names: IdList<Binding>;

    constructor(source: Source, projection: Projection) {
        this.source = source;
        this.projection = projection;
        this.flags = new Flags(source.code, projection);
        this.open = createList<Open>();
        this.pending = zeros(source.code.body.operationCount());
        this.names = new IdList<Binding>();
    }

    enter(this: mut<Scopes>, frame: mut<Frame>, scope: ScopeId): void {
        const region: borrow<Region | null> = this.projection.region(scope);
        if (region === null) throw new Error("Missing projected region");
        let state: Id<Binding> | null = null;
        if (needsCase(this.source.code, scope, region)) {
            const binding = frame.link.tree.bindings.add(new Binding("route"));
            frame.statement(new Variable(binding, null));
            state = binding;
        }
        appendRow(this.open, new Open(scope, state));
        frame.enter();
    }

    leave(this: mut<Scopes>, frame: mut<Frame>, body: IdList<Statement>): void {
        const open = popRow(this.open);
        const region: borrow<Region | null> = this.projection.region(open.scope);
        if (region === null) throw new Error("Missing projected region");
        protect(frame, this.source, this.projection, this.flags, open, region, body);
    }

    // The binding belongs to one activation of this Protect. A nested
    // finalizer writes its own selector and leaves its parent's alone.
    begin(this: mut<Scopes>, frame: mut<Frame>, protect: OperationId): void {
        if (this.source.code.continuations(protect).count < 2) return;
        const binding = frame.link.tree.bindings.add(new Binding("waiting"));
        frame.statement(new Variable(binding, null));
        this.names.append(binding);
        this.pending.replace(protect.position, this.names.count());
    }

    private name(waiting: WaitingId | null): Id<Binding> | null {
        if (waiting === null) return null;
        const protect = this.source.code.waiting(waiting).protect;
        const index = this.pending.at(protect.position);
        return index === 0 ? null : this.names.at(index - 1);
    }

    private arrive(frame: mut<Frame>, route: RouteId): void {
        let current = route;
        for (;;) {
            const to = this.source.code.route(current).to;
            if (is<ResumeWaiting>(to)) {
                current = this.source.code.waiting(to.waiting).resume;
                continue;
            }
            if (is<Finalizer>(to)) {
                const waiting = this.source.code.arrival(current).waiting;
                const binding = this.name(waiting);
                if (binding === null || waiting === null) return;
                const target = reference(frame.link.tree, binding);
                const value = integer(frame.link.tree, waiting.position);
                assign(frame, target, value);
            }
            return;
        }
    }

    private select(frame: mut<Frame>, start: StartId): void {
        const answer = this.source.code.answer(start);
        if (!is<Possible>(answer)) return;
        this.arrive(frame, answer.route);
        const exits = this.source.code.exits(start);
        for (let i: uint32 = 0; i < exits.count; i += 1) {
            const exit = this.source.code.exit(this.source.code.at(exits, i));
            for (let j = rowCount(this.open); j !== 0; j -= 1) {
                const open = rowAt(this.open, j - 1);
                const state = open.state;
                if (state === null || !exit.scope.same(open.scope)) continue;
                const target = reference(frame.link.tree, state);
                const value = integer(frame.link.tree, answer.route.position);
                assign(frame, target, value);
                break;
            }
        }
    }

    // A native throw or return from yield bypasses the success statements.
    private on(this: mut<Scopes>, frame: mut<Frame>, op: OperationId, way: EdgeWay, save: boolean): void {
        const starts = this.source.code.starts(op);
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const id = this.source.code.at(starts, i);
            const site = this.source.code.start(id).site;
            if (!is<Edge>(site) || !site.way.same(way) || !is<Possible>(this.source.code.answer(id))) continue;
            const waiting = this.source.code.start(id).waiting;
            const selector = this.name(waiting);
            if (selector === null || waiting === null) {
                this.select(frame, id);
                if (save) this.flags.before(frame, id);
                else this.flags.apply(frame, id);
                return;
            }
            frame.enter();
            this.select(frame, id);
            this.flags.apply(frame, id);
            const rows = frame.leave();
            if (rows.count() === 0) continue;
            const value = reference(frame.link.tree, selector);
            const expected = integer(frame.link.tree, waiting.position);
            const condition = binary(frame.link.tree, operatorEqual, value, expected);
            const block = frame.link.tree.block(rows);
            frame.statement(new If(condition, block, null));
        }
    }

    before(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        const step = this.source.code.body.row(operation).operation;
        this.on(frame, operation, is<Start | Yield>(step) ? wayClosed : wayFailed, true);
    }

    after(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        this.flags.restore(frame);
        this.on(frame, operation, wayCompleted, false);
    }

    leaving(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        this.on(frame, operation, wayLeft, false);
    }

    empty(frame: mut<Frame>, scope: ScopeId): void {
        const region: borrow<Region | null> = this.projection.region(scope);
        if (region === null) return;
        for (let i: uint32 = 0; i < region.exits.count(); i += 1) {
            const start = region.exits.at(i);
            const site = this.source.code.start(start).site;
            if (!is<Empty>(site) || !site.block.same(region.block)) continue;
            this.select(frame, start);
            this.flags.apply(frame, start);
        }
    }

    private replaceStart(operation: OperationId): StartId | null {
        const starts = this.source.code.starts(operation);
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const id = this.source.code.at(starts, i);
            if (is<Replace>(this.source.code.start(id).site) && is<Possible>(this.source.code.answer(id))) return id;
        }
        return null;
    }

    private first(operation: OperationId): ActionId | null {
        const start = this.replaceStart(operation);
        if (start === null) return null;
        const answer = this.source.code.answer(start);
        return is<Possible>(answer) ? this.source.code.route(answer.route).first : null;
    }

    previousWork(operation: OperationId): boolean {
        for (let at = this.first(operation); at !== null; at = this.source.code.action(at).then) {
            if (this.projection.changes(at).count() !== 0) return true;
            if (!is<Install>(this.source.code.action(at).work) && this.projection.work(at)) return true;
        }
        return false;
    }

    previousThrows(operation: OperationId): boolean {
        for (let at = this.first(operation); at !== null; at = this.source.code.action(at).then) {
            if (this.projection.fails(at)) return true;
        }
        return false;
    }

    previous(frame: mut<Frame>, operation: OperationId): IdList<Statement> {
        const start = this.replaceStart(operation);
        if (start !== null) this.flags.apply(frame, start);
        return actions(frame, this.source, this.projection, this.flags, this.first(operation), null);
    }
}
