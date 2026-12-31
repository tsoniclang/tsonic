import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { Edge, wayClosed, wayCompleted, wayEnded, wayFailed, wayLeft, wayNo, wayYes } from "../../core/bodies/edge.js";
import type { Facts, Outcome } from "../../core/bodies/verified.js";
import { afterLoop, BlockWalk, enterStep, loopBody, loopStep, suspends } from "../../core/bodies/walk.js";
import {
    Breaking,
    ClosingBody,
    Continuing,
    ExcludedArm,
    Normal,
    NoSuchOutcome,
    ResolvedEffect,
    type Proof,
    type Reason,
    Raising,
    Returning,
    Unreachable,
    Void,
} from "../../core/bodies/ways.js";
import {
    type Frame,
    AfterLoop,
    Caller,
    CallerError,
    Closer,
    Closing,
    Completed,
    Context,
    type Destination,
    Empty,
    EnterBody,
    Finalizer,
    First,
    Handler,
    Impossible,
    LoopBody,
    LoopStep,
    Next,
    Paused,
    Possible,
    Replace,
    ResumeWaiting,
    type Route,
    type RouteId,
    Shorten,
    type Site,
    Start,
    type StartId,
    Suspend,
    Waiting,
    type WaitingId,
} from "../../core/bodies/release.js";
import { Advance, Await, Choose, Leave, Loop, Protect, Scope } from "../../core/operations/control.js";
import { type OperationId, OperationRow } from "../../core/operations/operation.js";
import { Write } from "../../core/operations/transfer.js";
import type { Block } from "../../core/storage/block.js";
import { rootScope, type ScopeId, ScopeMark } from "../../core/storage/marks.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import {
    afterOperation,
    beforeOperation,
    closedRoute,
    departing,
    emptyBlock,
    endedRoute,
    enteringBody,
    failedEnd,
    failedRoute,
    leavingBody,
    leftRoute,
    noRoute,
    type Points,
    replacing,
    resuming,
    shortening,
    suspended,
    yesRoute,
} from "../state/recording.js";
import type { Records } from "../places/records.js";
import { leaveReason } from "../effects/waiting.js";

export class Groups<Row> {
    private ids: List<IdList<Row>>;

    constructor(count: uint32) {
        this.ids = createList<IdList<Row>>();
        for (let i: uint32 = 0; i < count; i += 1) {
            appendRow(this.ids, new IdList<Row>());
        }
    }

    add(this: mut<Groups<Row>>, index: uint32, id: Id<Row>): void {
        let list: mut<IdList<Row>> = editRow(this.ids, index);
        list.append(id);
    }

    at(index: uint32): borrow<IdList<Row>, this> {
        return rowAt(this.ids, index);
    }
}

// One number per occurrence, including an independent number for each empty block.
class Tree {
    parent: Uint32Vector;
    arm: Uint32Vector;
    scope: Uint32Vector;
    block: Uint32Vector;
    sibling: Uint32Vector;
    finalizer: Uint32Vector;
    children: PairIndex;

    constructor(body: Body, facts: mut<Facts>) {
        this.parent = new Uint32Vector(0xffff_ffff);
        this.arm = new Uint32Vector(0xffff_ffff);
        this.scope = new Uint32Vector(0xffff_ffff);
        this.block = zeros(body.operationCount());
        this.sibling = zeros(body.operationCount());
        this.finalizer = new Uint32Vector(0xffff_ffff);
        this.children = new PairIndex();
        let walk = new BlockWalk(body);
        while (walk.more()) {
            const item = walk.next(body);
            const index = facts.blocks.add(item.block).position;
            let scope = rootScope();
            let current: uint32 = 0;
            if (item.owner !== 0) {
                const parent = new Id<OperationRow>(item.owner - 1);
                const op = body.row(parent).operation;
                scope = is<Scope>(op) ? op.mark : new Id<ScopeMark>(this.scope.at(this.block.at(parent.position)));
                current =
                    is<Protect>(op) && op.finalizer !== null && item.last
                        ? item.owner
                        : this.finalizer.at(this.block.at(parent.position));
                this.children.insert(parent.position, item.ordinal, index);
            }
            this.finalizer.append(current);
            this.parent.append(item.owner);
            this.arm.append(item.ordinal);
            this.scope.append(scope.position);
            for (let j: uint32 = 0; j < item.block.count; j += 1) {
                const id = body.operation(item.block, j);
                this.block.replace(id.position, index);
                if (j + 1 < item.block.count) {
                    this.sibling.replace(id.position, body.operation(item.block, j + 1).position + 1);
                }
            }
        }
    }

    // A pending activation survives entry to a nested finalizer only
    // while the latter is inside that activation's own finalizer.
    enclosing(facts: Facts, id: OperationId, pending: WaitingId | null): WaitingId | null {
        const enclosing = this.finalizer.at(this.block.at(id.position));
        if (enclosing === 0) {
            return null;
        }
        let outer = pending;
        while (outer !== null) {
            const waiting = facts.waiting.at(outer);
            if (waiting.protect.position + 1 === enclosing) {
                return outer;
            }
            outer = waiting.parent;
        }
        throw new Error("Missing enclosing finalizer");
    }

    child(id: OperationId, side: uint32): First {
        const index = this.children.lookup(id.position, side);
        if (index === null) {
            throw new Error("Missing selected arm");
        }
        return new First(new Id<Block>(index));
    }
}

// Deferred transfers have a route but no independently executable start.
// A failed end adds its own start only after the action number is known.
export class Transfer implements ImplicitlyCopyable {
    readonly point: uint32;
    readonly reason: Reason;
    readonly to: Destination;
    readonly arrival: Context;
    readonly start: StartId | null;

    constructor(point: uint32, reason: Reason, to: Destination, arrival: Context, start: StartId | null) {
        this.point = point;
        this.reason = reason;
        this.to = to;
        this.arrival = arrival;
        this.start = start;
    }
}

function nextPhase(loop: Loop, side: uint32): Destination {
    const next = afterLoop(loop, side === 0 ? loopBody : loopStep, null);
    return next.same(enterStep) ? new LoopStep(loop.mark) : new LoopBody(loop.mark);
}

function base(): Context {
    return new Context(null, null);
}
function opAt(position: uint32): OperationId {
    return new Id<OperationRow>(position);
}

// A frame is local. Only the matching caller binds its parent. The row
// index is never combined with that of every inherited activation.
class Frames {
    private contexts: List<Context>;
    private routes: PairIndex;
    private calls: PairIndex;
    private resumes: PairIndex;

    constructor(points: Points) {
        this.contexts = createList<Context>();
        appendRow(this.contexts, base());
        this.routes = new PairIndex();
        this.calls = new PairIndex();
        this.resumes = new PairIndex();
        for (let p: uint32 = 0; p < points.count(); p += 1) {
            if (points.phase(p) === resuming) {
                const number = this.resumes.count();
                this.resumes.insert(p, 0, number);
            }
            for (let j: uint32 = 0; j < points.incoming(p); j += 1) {
                const edge = points.predecessor(p, j);
                const from = points.from(edge);
                if (points.phase(p) === failedEnd) {
                    continue;
                }
                this.routes.insert(from, points.route(edge), p);
                const mate = points.mate(edge);
                if (mate !== null && mate === from) {
                    this.calls.insert(from, 0, points.frame(p));
                }
            }
        }
    }

    allocate(this: mut<Frames>, points: Points, tree: Tree, facts: mut<Facts>, waiting: mut<Groups<Waiting>>): void {
        for (let p: uint32 = 0; p < points.count(); p += 1) {
            while (rowCount(this.contexts) <= points.frame(p)) {
                const frame = points.frameAt(rowCount(this.contexts));
                const parent: Context = rowAt(this.contexts, frame.outer);
                const protect = frame.protect;
                const reason = frame.reason;
                const resume = frame.resume;
                const close = frame.closing;
                if (close !== null) {
                    const id = facts.closings.add(new Closing(close, parent.closing));
                    appendRow(this.contexts, new Context(parent.waiting, id));
                } else {
                    if (protect === null || reason === null || resume === null) {
                        throw new Error("Missing waiting transfer");
                    }
                    const index = this.resumes.lookup(resume, 0);
                    if (index === null) {
                        throw new Error("Undefined resume route");
                    }
                    const route = new Id<Route>(index);
                    const retained = tree.enclosing(facts, protect, parent.waiting);
                    const id = facts.waiting.add(new Waiting(protect, reason, route, retained, parent.closing));
                    waiting.add(protect.position, id);
                    appendRow(this.contexts, new Context(id, parent.closing));
                }
            }
        }
    }

    get(frame: uint32): Context {
        return rowAt(this.contexts, frame);
    }
    next(point: uint32, way: uint32): uint32 | null {
        return this.routes.lookup(point, way);
    }
    waiting(point: uint32): uint32 | null {
        return this.calls.lookup(point, 0);
    }
}

// A point may have a completed edge, a failing edge, and a suspension.
// The point before it is an input to that transfer, not a second start.
export class Routes {
    private readonly body: borrow<Body, records>;
    private readonly points: borrow<Points, records>;
    private readonly tree: Tree;
    private readonly frames: Frames;
    private readonly error: SlotId;
    private transfers: List<Transfer>;
    private seen: PairIndex;
    private byPoint: PairIndex;
    private suspensions: uint32;
    operations: Groups<Start>;
    scopes: Groups<Start>;
    continuations: Groups<Waiting>;
    needsError: boolean;

    constructor(records: Records, error: SlotId, facts: mut<Facts>) {
        const points: borrow<Points> = records.points;
        const body: borrow<Body> = records.body;
        this.body = body;
        this.points = points;
        this.error = error;
        this.tree = new Tree(body, facts);
        this.operations = new Groups<Start>(body.operationCount());
        this.scopes = new Groups<Start>(body.scopeCount());
        let frames = new Frames(points);
        let continuations = new Groups<Waiting>(body.operationCount());
        frames.allocate(points, this.tree, facts, continuations);
        this.frames = move(frames);
        this.continuations = move(continuations);
        this.needsError = false;
        this.seen = new PairIndex();
        this.byPoint = new PairIndex();
        this.suspensions = 0;
        this.transfers = createList<Transfer>();
    }

    count(): uint32 {
        return rowCount(this.transfers);
    }
    at(position: uint32): Transfer {
        return rowAt(this.transfers, position);
    }
    context(point: uint32): Context {
        return this.frames.get(this.points.frame(point));
    }

    private restored(facts: Facts, id: WaitingId): Context {
        const row = facts.waiting.at(id);
        return new Context(row.parent, row.closing);
    }

    // A saved route can outlive the caller's pending return. Its actions
    // start in exactly the context restored by the finalizer's normal exit.
    actionContext(facts: Facts, point: uint32): Context {
        if (this.points.phase(point) !== resuming) {
            return this.context(point);
        }
        return this.restored(facts, this.pushed(this.points.site(point)));
    }

    private incoming(point: uint32): uint32 {
        if (this.points.incoming(point) === 0) {
            throw new Error("Departure without an origin");
        }
        return this.points.predecessor(point, 0);
    }

    private pushed(point: uint32): WaitingId {
        const frame = this.frames.waiting(point);
        if (frame === null) {
            throw new Error("No continuation at finalizer entry");
        }
        const id = this.frames.get(frame).waiting;
        if (id === null) {
            throw new Error("A close is not a finalizer");
        }
        return id;
    }

    private normal(block: uint32, point: uint32): Destination {
        const owner = this.tree.parent.at(block);
        if (owner === 0) {
            return new Caller(new Void());
        }
        const id = opAt(owner - 1);
        const op = this.body.row(id).operation;
        const side = this.tree.arm.at(block);
        if (is<Loop>(op)) {
            return nextPhase(op, side);
        }
        if (is<Protect>(op) && op.finalizer !== null) {
            const last: uint32 = op.handler === null ? 1 : 2;
            if (side !== last) {
                return new Finalizer(this.pushed(point));
            }
            const waiting = this.context(point).waiting;
            if (waiting === null) {
                throw new Error("Finalizer without pending transfer");
            }
            return new ResumeWaiting(waiting);
        }
        return new Completed(id);
    }

    private delivery(point: uint32, source: OperationId, reason: Reason, target: uint32 | null): Destination {
        if (this.frames.waiting(point) !== null) {
            return new Finalizer(this.pushed(point));
        }
        if (is<Returning>(reason)) {
            return new Caller(reason.result);
        }
        if (is<ClosingBody>(reason)) {
            return new Closer(reason.error);
        }
        if (is<Breaking>(reason)) {
            return new AfterLoop(reason.loop);
        }
        if (is<Continuing>(reason)) {
            // The finalizer may always displace this transfer. Its saved destination
            // still follows the phase containing the original continue.
            let block = this.tree.block.at(source.position);
            while (this.tree.parent.at(block) !== 0) {
                const parent = opAt(this.tree.parent.at(block) - 1);
                const op = this.body.row(parent).operation;
                if (is<Loop>(op) && op.mark.same(reason.loop)) {
                    return nextPhase(op, this.tree.arm.at(block));
                }
                block = this.tree.block.at(parent.position);
            }
            throw new Error("Unmatched continue");
        }
        if (!is<Raising>(reason)) {
            throw new Error("No outward transfer");
        }
        if (target === null || this.points.phase(target) === leavingBody) {
            return new CallerError(reason.error);
        }
        const parent = this.tree.parent.at(this.blockAt(target));
        if (parent === 0) {
            throw new Error("Handler without protected block");
        }
        const id = opAt(parent - 1);
        const op = this.body.row(id).operation;
        if (!is<Protect>(op) || op.handler === null) {
            throw new Error("Missing error destination");
        }
        return new Handler(id, op.handler.error);
    }

    private blockAt(point: uint32): uint32 {
        const site = this.points.site(point);
        return this.points.phase(point) === emptyBlock ? site : this.tree.block.at(site);
    }

    private route(this: mut<Routes>, facts: mut<Facts>, t: Transfer): void {
        const start = t.start;
        const position = rowCount(this.transfers);
        if (start !== null) {
            facts.answers.append(new Possible(new Id<Route>(position)));
        }
        this.byPoint.insert(t.point, 0, position);
        appendRow(this.transfers, t);
    }

    private enter(
        this: mut<Routes>,
        facts: mut<Facts>,
        site: Site,
        context: Context,
        owner: OperationId | ScopeId,
    ): StartId {
        const id = facts.starts.add(new Start(site, context.waiting, context.closing));
        if (is<Id<OperationRow>>(owner)) {
            this.operations.add(owner.position, id);
        } else {
            this.scopes.add(owner.position, id);
        }
        return id;
    }

    private exit(this: mut<Routes>, facts: mut<Facts>, point: uint32, id: OperationId, route: uint32): StartId {
        const way = route === closedRoute ? wayClosed : route === leftRoute ? wayLeft : wayFailed;
        const from = this.points.from(this.incoming(point));
        const context = this.context(from);
        const start = this.enter(facts, new Edge(id, way), context, id);
        return start;
    }

    private abrupt(
        this: mut<Routes>,
        facts: mut<Facts>,
        point: uint32,
        start: StartId | null,
        way: uint32,
        id: OperationId,
    ): void {
        const target = this.frames.next(point, way);
        const arrival = target === null ? base() : this.context(target);
        let reason: Reason =
            way === closedRoute
                ? new ClosingBody(null)
                : way === leftRoute
                  ? leaveReason(this.body, id, this.error)
                  : new Raising(this.error);
        if (is<Raising>(reason)) {
            this.needsError = true;
            // A local finalizer saves a throw even while another transfer
            // is closing the body. Only leaving that cleanup changes the reason.
            if (this.context(point).closing !== null) {
                const escaping =
                    this.frames.waiting(point) === null
                        ? target === null || this.points.phase(target) === leavingBody
                        : is<ClosingBody>(facts.waiting.at(this.pushed(point)).reason);
                if (escaping) {
                    reason = new ClosingBody(this.error);
                }
            }
        }
        const to = this.delivery(point, id, reason, target);
        this.route(facts, new Transfer(point, reason, to, arrival, start));
    }

    private ordinary(this: mut<Routes>, facts: mut<Facts>, point: uint32, start: StartId, to: Destination): void {
        let arrival = this.context(point);
        if (is<Finalizer>(to)) {
            arrival = new Context(to.waiting, facts.waiting.at(to.waiting).closing);
        }
        if (is<ResumeWaiting>(to)) {
            arrival = this.restored(facts, to.waiting);
        }
        this.route(facts, new Transfer(point, new Normal(), to, arrival, start));
    }

    private branch(this: mut<Routes>, facts: mut<Facts>, point: uint32, route: uint32): void {
        const id = opAt(this.points.site(point));
        const site: Site = new Edge(id, route === yesRoute ? wayYes : route === noRoute ? wayNo : wayEnded);
        const context = this.context(point);
        const start = this.enter(facts, site, context, id);
        if (this.frames.next(point, route) === null) {
            const proof: Proof = route === endedRoute ? new NoSuchOutcome() : new ExcludedArm();
            facts.answers.append(new Impossible(facts.proofs.add(proof)));
            return;
        }
        const to: Destination = this.tree.child(id, route === noRoute ? 1 : 0);
        this.ordinary(facts, point, start, to);
    }

    private project(this: mut<Routes>, facts: mut<Facts>, point: uint32, outcomes: List<Outcome>): void {
        const phase = this.points.phase(point);
        const site = this.points.site(point);
        const id = opAt(site);
        const context = this.context(point);
        if (phase === enteringBody) {
            const start = this.enter(facts, new EnterBody(), context, rootScope());
            this.ordinary(facts, point, start, new First(new Id<Block>(0)));
        } else if (phase === emptyBlock) {
            const scope = new Id<ScopeMark>(this.tree.scope.at(site));
            this.seen.insert(site, 20, 1);
            const start = this.enter(facts, new Empty(new Id<Block>(site)), context, scope);
            const target = this.normal(site, point);
            this.ordinary(facts, point, start, target);
        } else if (phase === departing) {
            const route = this.points.route(this.incoming(point));
            const start = this.exit(facts, point, id, route);
            this.abrupt(facts, point, start, route, id);
        } else if (phase === failedEnd) {
            this.abrupt(facts, point, null, failedRoute, id);
        } else if (phase === afterOperation) {
            const next = this.tree.sibling.at(site);
            const to: Destination =
                next === 0 ? this.normal(this.tree.block.at(site), point) : new Next(opAt(next - 1));
            const start = this.enter(facts, new Edge(id, wayCompleted), context, id);
            this.ordinary(facts, point, start, to);
        } else if (phase === replacing || phase === shortening) {
            const special: Site = phase === replacing ? new Replace(id) : new Shorten(id);
            const start = this.enter(facts, special, context, id);
            this.ordinary(facts, point, start, new Completed(id));
        } else if (phase === suspended) {
            const frame = new Id<Frame>(this.suspensions);
            this.suspensions += 1;
            const start = this.enter(facts, new Suspend(id), context, id);
            this.ordinary(facts, point, start, new Paused(id, frame));
            const op = this.body.row(id).operation;
            const outcome: Outcome = rowAt(outcomes, id.position);
            if ((is<Await>(op) || is<Advance>(op)) && !outcome.fails) {
                this.enter(facts, new Edge(id, wayFailed), context, id);
                facts.answers.append(new Impossible(facts.proofs.add(new ResolvedEffect())));
            }
            if (!outcome.completes) {
                this.enter(facts, new Edge(id, wayCompleted), context, id);
                facts.answers.append(new Impossible(facts.proofs.add(new NoSuchOutcome())));
            }
        } else if (phase === beforeOperation) {
            const op = this.body.row(id).operation;
            if (is<Choose>(op)) {
                this.branch(facts, point, yesRoute);
                this.branch(facts, point, noRoute);
            } else if (is<Advance>(op)) {
                this.branch(facts, point, endedRoute);
            }
        }
    }

    private resume(this: mut<Routes>, facts: mut<Facts>, point: uint32): void {
        const caller = this.points.site(point);
        const frame = this.frames.waiting(caller);
        if (frame === null) {
            throw new Error("Resume without invocation");
        }
        const control = this.points.frameAt(frame);
        const protect = control.protect;
        const reason = control.reason;
        if (protect === null || reason === null) {
            throw new Error("Missing pending reason");
        }
        if (is<Normal>(reason)) {
            const context = this.context(point);
            this.route(facts, new Transfer(point, reason, new Completed(protect), context, null));
            return;
        }
        const from = this.points.origin(caller);
        const way = this.points.phase(from) === failedEnd ? failedRoute : this.points.route(this.incoming(from));
        const id = opAt(this.points.site(from));
        this.abrupt(facts, point, null, way, id);
    }

    private omitted(this: mut<Routes>, facts: mut<Facts>, id: OperationId, site: Site, proof: Proof): void {
        this.enter(facts, site, base(), id);
        facts.answers.append(new Impossible(facts.proofs.add(proof)));
    }

    private excluded(this: mut<Routes>, facts: mut<Facts>, outcomes: List<Outcome>): void {
        for (let i: uint32 = 0; i < this.body.operationCount(); i += 1) {
            const id = opAt(i);
            const op = this.body.row(id).operation;
            const outcome: Outcome = rowAt(outcomes, i);
            if (outcome.reached) {
                continue;
            }
            if (is<Choose>(op)) {
                this.omitted(facts, id, new Edge(id, wayYes), new Unreachable());
                this.omitted(facts, id, new Edge(id, wayNo), new Unreachable());
            } else if (is<Advance>(op)) {
                this.omitted(facts, id, new Edge(id, wayEnded), new Unreachable());
            } else if (is<Write>(op)) {
                this.omitted(facts, id, new Replace(id), new Unreachable());
            } else if (is<Leave>(op)) {
                this.omitted(facts, id, new Edge(id, wayLeft), new Unreachable());
            }
            if (suspends(op)) {
                this.omitted(facts, id, new Suspend(id), new Unreachable());
                this.omitted(facts, id, new Edge(id, wayClosed), new Unreachable());
            }
        }
        for (let i: uint32 = 0; i < facts.blocks.count(); i += 1) {
            const block = new Id<Block>(i);
            if (facts.blocks.at(block).count !== 0 || this.seen.lookup(i, 20) !== null) {
                continue;
            }
            const scope = new Id<ScopeMark>(this.tree.scope.at(i));
            this.enter(facts, new Empty(block), base(), scope);
            facts.answers.append(new Impossible(facts.proofs.add(new Unreachable())));
        }
    }

    build(this: mut<Routes>, facts: mut<Facts>, outcomes: List<Outcome>): void {
        for (let p: uint32 = 0; p < this.points.count(); p += 1) {
            if (this.points.phase(p) === resuming) {
                this.resume(facts, p);
            }
        }
        for (let p: uint32 = 0; p < this.points.count(); p += 1) {
            if (this.points.phase(p) !== resuming) {
                this.project(facts, p, outcomes);
            }
        }
        this.excluded(facts, outcomes);
    }

    scopeOf(id: OperationId): ScopeId {
        return new Id<ScopeMark>(this.tree.scope.at(this.tree.block.at(id.position)));
    }

    atPoint(point: uint32): StartId | null {
        const number = this.byPoint.lookup(point, 0);
        return number === null ? null : this.at(number).start;
    }

    transfer(point: uint32): RouteId {
        const number = this.byPoint.lookup(point, 0);
        if (number === null) {
            throw new Error("Missing transfer at flow point");
        }
        return new Id<Route>(number);
    }
}
