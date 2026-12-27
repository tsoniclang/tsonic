import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { type Edge, wayClosed, wayFailed, wayLeft } from "../../core/bodies/edge.js";
import { Breaking, ClosingBody, Continuing, Normal, Raising, type Reason, Returning, Value, Void } from "../../core/bodies/ways.js";
import { after, BlockWalk, enterBody, enterStep, type LoopNext } from "../../core/bodies/walk.js";
import { BreakExit, ContinueExit, Leave, ReturnExit } from "../../core/operations/control.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Matches } from "../../flow/routes.js";
import { Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Departing } from "../effects/waiting.js";
import { afterOperation, beforeOperation, closedRoute, completedRoute, ControlFrame, departing, emptyBlock, enteringBody,
    everything, failedEnd, failedRoute, leavingBody, leftRoute, Points, type Recording, resuming, suspended } from "../state/recording.js";

// The child number is in written order, even for siblings whose blocks
// both contain zero operations and share the same empty pool run.
class Blocks {
    private children: PairIndex;
    private starts: Uint32Vector;

    constructor(body: Body) {
        let walk = new BlockWalk(body);
        let children = new PairIndex();
        let starts = new Uint32Vector(0xffff_ffff);
        let positions = new Uint32Vector(body.rows.operations.count() + 1);
        positions.extend(body.rows.operations.count() + 1);
        while (walk.more()) {
            const row = walk.next(body);
            const ordinal = positions.at(row.owner);
            positions.replace(row.owner, ordinal + 1);
            children.insert(row.owner, ordinal, starts.count());
            const block = row.block;
            starts.append(block.count === 0 ? 0 : body.rows.operation(block, 0).position + 1);
        }
        this.children = move(children);
        this.starts = move(starts);
    }

    entry(points: mut<Points>, owner: uint32, ordinal: uint32, frame: uint32): uint32 {
        const block = this.children.lookup(owner, ordinal);
        if (block === null) throw new Error("Missing child occurrence");
        const first = this.starts.at(block);
        return first === 0 ? points.point(block, emptyBlock, frame) : points.point(first - 1, beforeOperation, frame);
    }
}

export function routeOf(edge: Edge | null): uint32 {
    if (edge === null) return completedRoute;
    if (edge.way.same(wayClosed)) return closedRoute;
    if (edge.way.same(wayFailed)) return failedRoute;
    return edge.way.same(wayLeft) ? leftRoute : completedRoute;
}

export function waitingReason(body: Body, item: Departing): Reason {
    const edge = item.edge;
    if (item.closing) return new ClosingBody(item.failing ? item.slot : null);
    if (item.failing) {
        const error = item.slot;
        if (error === null) throw new Error("Waiting error has no slot");
        return new Raising(error);
    }
    if (edge === null) return new Normal();
    const operation = body.rows.operations.at(edge.operation).operation;
    if (!is<Leave>(operation)) throw new Error("Missing waiting transfer");
    const exit = operation.exit;
    if (is<BreakExit>(exit)) return new Breaking(exit.loop);
    if (is<ContinueExit>(exit)) return new Continuing(exit.loop);
    if (!is<ReturnExit>(exit)) throw new Error("Waiting throw without failure");
    const value = exit.value;
    if (value === null) return new Returning(new Void());
    const result = body.result;
    if (result === null) throw new Error("Unexpected return payload");
    return new Returning(new Value(value, result.type, result.content));
}

// This is the graph of reached transfers, with the structural vocabulary
// fixed before consulting any outcome. The root edge supplies entry facts.
export class Continuations {
    private blocks: Blocks;
    points: Points;
    private callers: Matches;
    private sources: PairIndex;
    private releases: PairIndex;
    here: uint32;

    constructor(body: Body) {
        const blocks = new Blocks(body);
        let points = new Points();
        const source = points.point(0, enteringBody, 0);
        const root = blocks.entry(points, 0, 0, 0);
        points.edge(source, root, completedRoute, null);
        this.here = root;
        this.blocks = move(blocks);
        this.points = move(points);
        this.callers = new Matches();
        this.sources = new PairIndex();
        this.releases = new PairIndex();
    }

    take(this: mut<Continuations>): Points {
        const found = move(this.points);
        this.points = new Points();
        return move(found);
    }

    frame(): uint32 { return this.points.frame(this.here); }

    child(this: mut<Continuations>, owner: OperationId, ordinal: uint32, frame: uint32): uint32 {
        return this.blocks.entry(this.points, owner.position + 1, ordinal, frame);
    }

    loop(this: mut<Continuations>, id: OperationId, to: LoopNext, frame: uint32): uint32 {
        if (to.same(after)) return this.points.point(id.position, afterOperation, frame);
        if (to.same(enterStep)) return this.child(id, 1, frame);
        if (to.same(enterBody)) return this.child(id, 0, frame);
        throw new Error("Loop does not receive this exit");
    }

    link(this: mut<Continuations>, to: uint32, route: uint32): void {
        this.points.edge(this.here, to, route, null);
        this.here = to;
    }

    before(this: mut<Continuations>, id: OperationId): void {
        const frame = this.frame();
        const to = this.points.point(id.position, beforeOperation, frame);
        if (this.here !== to) this.link(to, completedRoute);
    }

    finished(this: mut<Continuations>, id: OperationId): void {
        const frame = this.frame();
        const to = this.points.point(id.position, afterOperation, frame);
        if (this.here !== to) this.link(to, completedRoute);
    }

    start(this: mut<Continuations>, id: OperationId, ordinal: uint32, route: uint32): void {
        const frame = this.frame();
        const to = this.child(id, ordinal, frame);
        this.link(to, route);
    }

    leave(this: mut<Continuations>, edge: Edge): void {
        const frame = this.frame();
        const route = routeOf(edge);
        let to: uint32;
        if (edge.way.same(wayClosed)) {
            const close = this.close(edge.operation, frame);
            to = this.points.point(edge.operation.position, suspended, close);
        } else to = this.points.point(edge.operation.position, departing, frame);
        this.link(to, route);
    }

    failed(this: mut<Continuations>, scope: uint32): void {
        const frame = this.frame();
        const next = this.releases.count();
        const failure = this.releases.insert(this.here, scope, next) ?? next;
        const to = this.points.point(failure, failedEnd, frame);
        this.link(to, failedRoute);
    }

    exit(this: mut<Continuations>, edge: Edge): void {
        const frame = this.frame();
        const to = this.points.point(0, leavingBody, frame);
        this.link(to, routeOf(edge));
    }

    close(this: mut<Continuations>, id: OperationId, outer: uint32): uint32 {
        const saved = new ControlFrame(null, null, null, outer, id);
        return this.points.context(this.here, 0, saved);
    }

    wait(this: mut<Continuations>, id: OperationId, reason: Reason, resume: uint32, outer: uint32): uint32 {
        const saved = new ControlFrame(id, reason, resume, outer, null);
        return this.points.context(this.here, id.position + 1, saved);
    }

    // Enter with the exact caller and control input. Returning to another
    // continuation with the same body is not a legal successor.
    enter(this: mut<Continuations>, id: OperationId, ordinal: uint32, reason: Reason, route: uint32): void {
        const outer = this.frame();
        const source = this.here;
        const resume = this.points.point(source, resuming, outer);
        const frame = this.wait(id, reason, resume, outer);
        const entry = this.child(id, ordinal, frame);
        const key = this.callers.entry(entry, route);
        this.callers.call(key, source);
        this.sources.insert(frame, 0, key);
        this.points.edge(source, entry, route, source);
        this.here = entry;
    }

    resume(this: mut<Continuations>, caller: uint32, route: uint32): void {
        const frame = this.frame();
        const key = this.sources.lookup(frame, 0);
        const destination = this.points.frameAt(frame).resume;
        if (key === null || destination === null || this.callers.callers(key) !== 1
            || this.callers.caller(key, 0) !== caller) throw new Error("Unmatched finalizer return");
        this.callers.deliver(key, destination, route);
        this.points.edge(this.here, destination, route, caller);
        this.here = destination;
    }

    record(failed: boolean, closing: boolean): Recording { return everything.at(this.here, failed, closing); }
}
