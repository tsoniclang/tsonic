import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Edge, type EdgeWay, wayClosed, wayCompleted, wayFailed, wayLeft } from "@core/bodies/edge";
import { Empty, FirstStore, Install, Possible, Replace, Shorten, type StartId } from "@core/bodies/release";
import type { ScopeId } from "@core/storage/marks";
import { Start, Yield } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import type { Verified } from "@core/bodies/verified";
import { appendRow, popRow } from "@platform/list";
import { type borrow, Error, is, type mut, type origins, type uint32 } from "@platform/core";
import type { Block } from "../../tree/block.js";
import { Binding } from "../../tree/binding.js";
import { operatorEqual } from "../../tree/operator.js";
import { If, type Statement, Variable } from "../../tree/statement.js";
import { binary, integer, reference } from "../frame/expression.js";
import { Open, Routes } from "../releases/routes.js";
import type { Frame } from "../frame/frame.js";
import type { Region } from "@program/targets/control/regions";
import type { Projection } from "@program/targets/control/releases";
import { actions, Installation } from "../releases/tails.js";
import type { Source } from "../frame/source.js";
import { needsCase, protect } from "../releases/handler.js";

// JavaScript carries the pending transfer through finally. Select only
// the supplied work of the scopes that this start actually crosses.
export class Scopes {
    private readonly source: borrow<Source, source>;
    private readonly projection: borrow<Projection, projection>;
    routes: origins<Routes, source | projection>;

    constructor(source: Source, projection: Projection) {
        this.source = source;
        this.projection = projection;
        this.routes = new Routes(source, projection);
    }

    enter(this: mut<Scopes>, frame: mut<Frame>, scope: ScopeId): void {
        const region: borrow<Region | null> = this.projection.region(scope);
        if (region === null) {
            throw new Error("Missing projected region");
        }
        let state: Id<Binding> | null = null;
        if (needsCase(this.routes, scope, region)) {
            const binding = frame.link.tree.bindings.add(new Binding("route"));
            frame.statement(new Variable(binding, null));
            state = binding;
        }
        appendRow(this.routes.open, new Open(scope, state));
        frame.enter();
    }

    leave(this: mut<Scopes>, frame: mut<Frame>, body: IdList<Statement>): void {
        const open = popRow(this.routes.open);
        const region: borrow<Region | null> = this.projection.region(open.scope);
        if (region === null) {
            throw new Error("Missing projected region");
        }
        protect(frame, this.routes, open, region, body);
    }

    // A collection helper ends its entire detached range before throwing.
    // That exception leaves by FailedEnd of EndRemaining, including at a map hit.
    private transfer(start: StartId, way: EdgeWay): StartId | null {
        const answer = this.source.code.answer(start);
        if (!is<Possible>(answer)) {
            return null;
        }
        const site = this.source.code.start(start).site;
        if (is<Edge>(site)) {
            return site.way.same(way) ? start : null;
        }
        if (!is<Shorten>(site) || !way.same(wayFailed)) {
            return null;
        }
        const range = this.source.code.route(answer.route).first;
        if (range === null || !this.projection.fails(range)) {
            return null;
        }
        return this.routes.failure(range);
    }

    // Each waiting id already includes the close at entry to this finalizer.
    // An end that fails in this arm uses that action's own FailedEnd start.
    private dispatch(frame: mut<Frame>, id: StartId, store: Installation | null): void {
        const code: borrow<Verified> = this.source.code;
        const answer = code.answer(id);
        if (!is<Possible>(answer)) {
            return;
        }
        const waiting = code.start(id).waiting;
        const selector = this.routes.name(waiting);
        if (selector !== null) {
            frame.enter();
        }
        if (store === null) {
            this.routes.select(frame, id);
        }
        this.routes.flags.apply(frame, id);
        if (store !== null) {
            const first = code.route(answer.route).first;
            const actionsHere = actions(frame, this.routes, first, null, store);
            for (let i: uint32 = 0; i < actionsHere.count(); i += 1) {
                frame.include(actionsHere.at(i));
            }
        }
        if (selector === null || waiting === null) {
            return;
        }
        const rows = frame.leave();
        if (rows.count() === 0) {
            return;
        }
        const value = reference(frame.link.tree, selector);
        const expected = integer(frame.link.tree, waiting.position);
        const condition = binary(frame.link.tree, operatorEqual, value, expected);
        const block = frame.link.tree.block(rows);
        frame.statement(new If(condition, block, null));
    }

    // A native throw or return from yield bypasses the success statements.
    private on(this: mut<Scopes>, frame: mut<Frame>, op: OperationId, way: EdgeWay, save: boolean): void {
        const starts = this.source.code.starts(op);
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const id = this.transfer(this.source.code.at(starts, i), way);
            if (id === null) {
                continue;
            }
            if (save) {
                this.routes.flags.save(frame, id);
            }
            this.dispatch(frame, id, null);
        }
    }

    branch(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId, way: EdgeWay): void {
        this.on(frame, operation, way, false);
    }

    before(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        const step = this.source.code.body.row(operation).operation;
        this.on(frame, operation, is<Start | Yield>(step) ? wayClosed : wayFailed, true);
    }

    after(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        this.routes.flags.restore(frame);
        this.on(frame, operation, wayCompleted, false);
    }

    leaving(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        this.on(frame, operation, wayLeft, false);
    }

    empty(frame: mut<Frame>, scope: ScopeId): void {
        const region: borrow<Region | null> = this.projection.region(scope);
        if (region === null) {
            return;
        }
        for (let i: uint32 = 0; i < region.exits.count(); i += 1) {
            const start = region.exits.at(i);
            const site = this.source.code.start(start).site;
            if (!is<Empty>(site) || !site.block.same(region.block)) {
                continue;
            }
            this.dispatch(frame, start, null);
        }
    }

    previousWork(operation: OperationId): boolean {
        const code: borrow<Verified> = this.source.code;
        const starts = code.starts(operation);
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const start = code.at(starts, i);
            if (!is<Replace>(code.start(start).site)) {
                continue;
            }
            const answer = code.answer(start);
            if (!is<Possible>(answer)) {
                continue;
            }
            if (this.projection.changes(start).count() !== 0) {
                return true;
            }
            const first = code.route(answer.route).first;
            if (is<FirstStore>(code.replaced(start))) {
                if (first !== null && this.projection.changes(first).count() !== 0) {
                    return true;
                }
                continue;
            }
            for (let at = first; at !== null; at = code.action(at).then) {
                if (this.projection.changes(at).count() !== 0) {
                    return true;
                }
                if (!is<Install>(code.action(at).work) && this.projection.work(at)) {
                    return true;
                }
            }
        }
        return false;
    }

    replace(frame: mut<Frame>, operation: OperationId, store: Block): void {
        const code: borrow<Verified> = this.source.code;
        const starts = code.starts(operation);
        const install = new Installation(store, false);
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const id = code.at(starts, i);
            if (is<Replace>(code.start(id).site)) {
                this.dispatch(frame, id, install);
            }
        }
        for (let i: uint32 = 0; i < store.count; i += 1) {
            const statement = frame.link.tree.identity(store, i);
            frame.include(statement);
        }
    }
}
