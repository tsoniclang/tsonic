import { Reachability } from "./reachability.js";
import { Id } from "../../../base/identity/id.js";
import { zeros, Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { Edge, wayFailed, wayLeft } from "../../../core/bodies/edge.js";
import type { Child, Pause, Site } from "../../../core/bodies/links.js";
import {
    type Action,
    type ActionId,
    AfterLoop,
    type ClosingId,
    Empty,
    EnterBody,
    FailedEnd,
    Finalizer,
    First,
    type Frame,
    frameError,
    frameExhausted,
    Handler,
    LoopBody,
    LoopStep,
    Paused,
    Possible,
    Replace,
    ResumeWaiting,
    type RouteId,
    Shorten,
    Start,
    type StartId,
    Suspend,
    type WaitingId,
} from "../../../core/bodies/release.js";
import {
    Loop,
    Offer,
    Protected,
    ReturnValue,
    ThrowValue,
    Sequence,
    type StatementKind,
    Store,
    Traversal,
    Update,
} from "../../../core/bodies/statements.js";
import {
    ExpressionRef,
    type Occurrence,
    Point,
    Request,
    ScopeRef,
    StatementRef,
} from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import {
    Breaking,
    ClosingBody,
    Continuing,
    Raising,
    type Reason,
    Returning,
    Value,
} from "../../../core/bodies/ways.js";
import { Arithmetic, Bound, Convert, through } from "../../../core/operations/compute.js";
import {
    Advance,
    Await,
    Leave,
    Loop as Repeat,
    BreakExit,
    ContinueExit,
    ReturnExit,
    Produce,
    Start as StartProducer,
    Yield,
} from "../../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import type { BodyId, ClosureKey, InstanceKey } from "../../../core/storage/key.js";
import type { LoopId, ScopeId } from "../../../core/storage/marks.js";
import type { Operand, Place } from "../../../core/storage/place.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import { type Fault, faultConversionRange, arithmeticFault } from "../../../types/domains/operators.js";
import { ownedPassing, sameTypeId, type TypeId } from "../../../types/rows/type-rows.js";
import { Outline } from "../../rows/outline.js";
import { siteOf, type SourceSite } from "../../rows/program.js";
import type { ReadyTasks } from "../selection/ready.js";
import { Deliveries } from "./delivery.js";
import {
    Alternatives,
    AlwaysCheck,
    type Arrival,
    BoundCheck,
    type MeasuredLength,
    type BoundPolicy,
    BreakTo,
    CatchAt,
    Closing,
    Completion,
    Context,
    ContinueAt,
    ContinueHere,
    Departure,
    EntryKey,
    Event,
    EventSite,
    FinalizeAt,
    Finish,
    ImmediateProducer,
    Impossible,
    type Location,
    Normal,
    type Outcome,
    Outcomes,
    Path,
    PausePoints,
    Pending,
    Proven,
    Raise,
    Resumption,
    ReturnResult,
    Suspension,
    TestOnly,
    Transfer,
    Waiting,
} from "./events.js";
import { Actions, type Retained } from "./exits.js";
import { Flags } from "./flags.js";
import {
    type AlternativesAt,
    commonLocal,
    commonReplacement,
    commonFailure,
    commonLeave,
    coversSignals,
    Landings,
    proofOnly,
    resumption,
    roundEntry,
    resumesWaiting,
    SignalOwners,
    Starts,
} from "./signals.js";
import { Growth } from "./growth.js";
import type { Observations } from "./observations.js";

type NodeKind = StatementKind<Child, Pause, Point>;

function site(view: Observations, node: Occurrence): borrow<Site, view> {
    const tree = view.code.body.structure();
    if (is<ExpressionRef>(node)) {
        return rowAt(tree.expressions, node.position).site;
    }
    return rowAt(tree.statements, node.position).site;
}

function proofPoint(view: Observations, op: OperationId): Point {
    return view.code.body.structure().link(op).point;
}

function replacementOf(kind: NodeKind): Point | null {
    if (is<Store<Child>>(kind)) {
        return kind.replace;
    }
    return is<Update<Child>>(kind) ? kind.replace : null;
}

function replacementPoint(view: Observations, write: OperationId): Point {
    const point = proofPoint(view, write);
    const node = point.node;
    if (is<StatementRef>(node)) {
        const kind: borrow<NodeKind> = rowAt(view.code.body.structure().statements, node.position).kind;
        const replacement = replacementOf(kind);
        if (replacement !== null) {
            return replacement;
        }
    }
    return point;
}

function lexical(view: Observations, id: ScopeId): ScopeRef {
    const tree = view.code.body.structure();
    if (id.position < rowCount(tree.scopes) && rowAt(tree.scopes, id.position).proof.same(id)) {
        return new ScopeRef(view.owner, id.position);
    }
    for (let i: uint32 = 0; i < rowCount(tree.scopes); i += 1) {
        if (rowAt(tree.scopes, i).proof.same(id)) {
            return new ScopeRef(view.owner, i);
        }
    }
    throw new Error("No selected scope for an exit");
}

function emptyPoint(view: Observations, outline: Outline, number: uint32): Point {
    const tree = view.code.body.structure();
    const parent = outline.owner(number);
    if (parent === 0) {
        const row = rowAt(tree.statements, tree.root.position);
        if (is<Sequence>(row.kind)) {
            return row.kind.fallthrough;
        }
        throw new Error("No sequence at the body root");
    }
    const owner = new Id<OperationRow>(parent - 1);
    const point = proofPoint(view, owner);
    const ref = point.node;
    if (is<StatementRef>(ref)) {
        const row = rowAt(tree.statements, ref.position);
        if (is<Sequence>(row.kind)) {
            return row.kind.fallthrough;
        }
        if (is<Loop<Child>>(row.kind)) {
            return row.kind.onContinue;
        }
        if (is<Traversal<Child, Pause, Point>>(row.kind)) {
            // The empty back edge follows the round exit at onContinue.
            // It contributes no second completion to that end.
            return is<Repeat>(view.code.body.row(owner).operation) ? point : row.kind.onContinue;
        }
        if (is<Offer<Child, Pause>>(row.kind) && row.kind.delegated) {
            // The empty step follows delivery to our caller. The next
            // request is a separate operation with its own completion.
            return row.kind.waiting.resume;
        }
    }
    return point;
}

function attached(view: Observations, outline: Outline, start: Start): Point | null {
    const at = start.site;
    if (is<Edge>(at)) {
        return proofPoint(view, at.operation);
    }
    if (is<Replace>(at)) {
        return replacementPoint(view, at.write);
    }
    if (is<Shorten>(at)) {
        return proofPoint(view, at.call);
    }
    if (is<Suspend>(at)) {
        return proofPoint(view, at.operation);
    }
    if (is<Empty>(at)) {
        return emptyPoint(view, outline, at.block.position);
    }
    if (is<EnterBody>(at)) {
        const tree = view.code.body.structure();
        const row = rowAt(tree.statements, tree.root.position);
        if (is<Sequence>(row.kind)) {
            return row.kind.enter;
        }
    }
    return null;
}

function loopOperations(code: Verified): Uint32Vector {
    let loops = zeros(code.body.loopCount());
    const allOperations = code.body.operationCount();
    for (let i: uint32 = 0; i < allOperations; i += 1) {
        const op = code.body.row(new Id<OperationRow>(i)).operation;
        if (is<Repeat>(op)) {
            loops.replace(op.mark.position, i + 1);
        }
    }
    return move(loops);
}

function loopOperation(loops: Uint32Vector, loop: LoopId): OperationId {
    const index = loops.at(loop.position);
    if (index === 0) {
        throw new Error("Missing loop destination in selected body");
    }
    return new Id<OperationRow>(index - 1);
}

// Only an originating leave can displace the transfer of a running
// finalizer. An exit to a loop within it leaves that transfer pending.
function markFinalizers(
    view: Observations,
    blocks: Outline,
    loops: Uint32Vector,
    start: Start,
    marks: mut<Uint32Vector>,
): void {
    const site = start.site;
    let at = start.waiting;
    if (at === null || !is<Edge>(site) || !site.way.same(wayLeft) || !view.code.reached(site.operation)) {
        return;
    }
    const op = view.code.body.row(site.operation).operation;
    if (!is<Leave>(op)) {
        return;
    }
    const exit = op.exit;
    let target: OperationId | null = null;
    if (is<BreakExit>(exit)) {
        target = loopOperation(loops, exit.loop);
    } else if (is<ContinueExit>(exit)) {
        target = loopOperation(loops, exit.loop);
    } else if (!is<ReturnExit>(exit)) {
        return;
    }
    const tree = view.code.body.structure();
    while (at !== null) {
        const active = view.code.waiting(at);
        if (target !== null && blocks.contains(active.protect, target)) {
            break;
        }
        const node = protect(view, active.protect);
        const row = rowAt(tree.statements, node.position);
        if (!is<Protected>(row.kind) || row.kind.finalizer === null) {
            throw new Error("Missing active finalizer");
        }
        marks.replace(row.kind.finalizer.position, 1);
        at = active.parent;
    }
}

class Destinations {
    readonly starts: Starts;
    readonly blocks: Outline;
    readonly landings: Landings;
    private readonly loops: Uint32Vector;

    constructor(loops: owned<Uint32Vector>, blocks: owned<Outline>, landings: owned<Landings>, starts: owned<Starts>) {
        this.starts = move(starts);
        this.blocks = move(blocks);
        this.landings = move(landings);
        this.loops = move(loops);
    }

    loop(view: Observations, loop: LoopId): Point {
        return proofPoint(view, loopOperation(this.loops, loop));
    }
}

function loopStatement(point: Point): StatementRef {
    const node = point.node;
    if (!is<StatementRef>(node)) {
        throw new Error("Loop has no enclosing statement");
    }
    return node;
}

// A delegated offer has an implicit round. The request consumes the
// next item of the inner sequence and the offer suspends the outer one.
function delegatedRequest(view: Observations, node: StatementRef): Point {
    const row = rowAt(view.code.body.structure().statements, node.position);
    for (let i: uint32 = 0; i < rowCount(row.site.phases); i += 1) {
        if (is<Request>(rowAt(row.site.phases, i))) {
            const point = new Point(node, i);
            for (let j: uint32 = 0; j < view.points.count(point); j += 1) {
                const id = view.points.operation(point, j);
                if (is<Advance>(view.code.body.row(id).operation)) {
                    return point;
                }
            }
        }
    }
    throw new Error("Missing delegated sequence request");
}

function pending(view: Observations, outline: Destinations, reason: Reason): Pending {
    if (is<Returning>(reason)) {
        const result = reason.result;
        return is<Value>(result)
            ? new Pending(new ReturnResult(), view.binding(result.slot), result.mode)
            : new Pending(new ReturnResult(), null, ownedPassing);
    }
    if (is<Raising>(reason)) {
        return new Pending(new Raise(), view.binding(reason.error), ownedPassing);
    }
    if (is<ClosingBody>(reason)) {
        const error = reason.error;
        return new Pending(new Closing(), error === null ? null : view.binding(error), ownedPassing);
    }
    if (is<Breaking>(reason)) {
        return new Pending(
            new BreakTo(new StatementRef(view.owner, loopStatement(outline.loop(view, reason.loop)).position)),
            null,
            ownedPassing,
        );
    }
    if (is<Continuing>(reason)) {
        return new Pending(
            new ContinueAt(new StatementRef(view.owner, loopStatement(outline.loop(view, reason.loop)).position)),
            null,
            ownedPassing,
        );
    }
    return new Pending(new Normal(), null, ownedPassing);
}

function protect(view: Observations, id: OperationId): StatementRef {
    const node = proofPoint(view, id).node;
    if (!is<StatementRef>(node)) {
        throw new Error("Finalizer has no enclosing statement");
    }
    return node;
}

function loopArrival(view: Observations, outline: Destinations, loop: LoopId, leave: boolean, body: boolean): Point {
    const point = outline.loop(view, loop);
    const node = loopStatement(point);
    const row = rowAt(view.code.body.structure().statements, node.position);
    if (is<Loop<Child>>(row.kind)) {
        if (body) {
            return view.point(roundEntry(row.kind));
        }
        return view.point(leave ? row.kind.onBreak : row.kind.onContinue);
    }
    if (is<Traversal<Child, Pause, Point>>(row.kind)) {
        return view.point(leave ? row.kind.onBreak : body ? row.kind.request : row.kind.onContinue);
    }
    if (is<Offer<Child, Pause>>(row.kind) && row.kind.delegated) {
        return view.point(leave ? point : delegatedRequest(view, node));
    }
    throw new Error("Missing loop in selected body");
}

function arrival(view: Observations, outline: Destinations, route: RouteId): Arrival {
    const landing = outline.landings.at(route);
    const point = landing.point;
    if (point !== null) {
        return view.point(point);
    }
    const to = view.code.route(landing.route).to;
    if (is<First>(to)) {
        const at = emptyPoint(view, outline.blocks, to.block.position);
        const node = at.node;
        if (is<StatementRef>(node) && proofOnly(view.code, at)) {
            const row = rowAt(view.code.body.structure().statements, node.position);
            if (is<Traversal<Child, Pause, Point>>(row.kind)) {
                return view.point(row.kind.onContinue);
            }
        }
        return view.point(at);
    }
    if (is<Paused>(to)) {
        return view.point(proofPoint(view, to.point));
    }
    if (is<LoopStep>(to)) {
        return loopArrival(view, outline, to.loop, false, false);
    }
    if (is<AfterLoop>(to)) {
        return loopArrival(view, outline, to.loop, true, false);
    }
    if (is<LoopBody>(to)) {
        return loopArrival(view, outline, to.loop, false, true);
    }
    if (is<Handler>(to)) {
        const node = protect(view, to.protect);
        const row = rowAt(view.code.body.structure().statements, node.position);
        if (is<Protected>(row.kind) && row.kind.handler !== null) {
            return new CatchAt(new StatementRef(view.owner, row.kind.handler.body.position), view.binding(to.error));
        }
        throw new Error("Missing handler at a checked catch");
    }
    if (is<Finalizer>(to)) {
        const node = protect(view, view.code.waiting(to.waiting).protect);
        const row = rowAt(view.code.body.structure().statements, node.position);
        if (is<Protected>(row.kind) && row.kind.finalizer !== null) {
            return new FinalizeAt(
                new StatementRef(view.owner, row.kind.finalizer.position),
                outline.starts.context(to.waiting),
            );
        }
        throw new Error("Missing body at a checked finalizer");
    }
    if (is<ResumeWaiting>(to)) {
        const node = protect(view, view.code.waiting(to.waiting).protect);
        const row = rowAt(view.code.body.structure().statements, node.position);
        if (is<Protected>(row.kind)) {
            return view.point(row.kind.after);
        }
    }
    return new Finish();
}

function resumes(view: Observations, outline: Destinations, route: RouteId, include: boolean): List<Arrival> {
    let rows = createList<Arrival>();
    let at = route;
    for (let i: uint32 = 0; i <= view.code.waitingCount(); i += 1) {
        const to = view.code.route(outline.landings.at(at).route).to;
        if (include || i !== 0) {
            appendRow(rows, arrival(view, outline, at));
        }
        if (is<ResumeWaiting>(to)) {
            at = view.code.waiting(to.waiting).resume;
        } else if (is<Finalizer>(to)) {
            at = view.code.waiting(to.waiting).resume;
        } else {
            return move(rows);
        }
    }
    throw new Error("Cyclic continuation in selected body");
}

function closings(view: Observations, first: ClosingId | null): List<Point> {
    let rows = createList<Point>();
    let at = first;
    while (at !== null) {
        const item = view.code.closing(at);
        appendRow(rows, view.point(proofPoint(view, item.point)));
        at = item.outer;
    }
    return move(rows);
}

function context(view: Observations, outline: Destinations, id: WaitingId | null, closing: ClosingId | null): Context {
    let rows = createList<Waiting>();
    let at = id;
    while (at !== null) {
        const item = view.code.waiting(at);
        const point = view.point(proofPoint(view, item.protect));
        const after = resumes(view, outline, item.resume, true);
        appendRow(
            rows,
            new Waiting(
                point,
                outline.starts.context(at),
                pending(view, outline, item.reason),
                move(after),
                closings(view, item.closing),
            ),
        );
        at = item.parent;
    }
    return new Context(move(rows), closings(view, closing));
}

function operand(view: Observations, value: Operand): Location | ConstantId {
    if (is<Id<Place>>(value)) {
        return view.location(value);
    }
    return value;
}

function limit(view: Observations, point: Point, value: Operand): Location | ConstantId | MeasuredLength {
    if (is<Id<Place>>(value)) {
        const measured = view.measured(point, value);
        return measured === null ? view.location(value) : measured;
    }
    return value;
}

function checkAt(view: Observations, point: Point): Fault | BoundCheck | null {
    for (let i: uint32 = 0; i < view.points.count(point); i += 1) {
        const id = view.points.operation(point, i);
        const op = view.code.body.row(id).operation;
        if (is<Bound>(op)) {
            const policy: BoundPolicy = !view.code.fails(id)
                ? new Proven()
                : op.acknowledged
                  ? new TestOnly()
                  : new AlwaysCheck();
            return new BoundCheck(
                operand(view, op.index),
                limit(view, point, op.length),
                op.comparison.same(through),
                policy,
            );
        }
        if (is<Convert>(op) && op.fails) {
            return faultConversionRange;
        }
        if (is<Arithmetic>(op) && op.fails) {
            const fault = arithmeticFault(op.operator, op.domain);
            if (fault === null) {
                throw new Error("Missing checked arithmetic fault");
            }
            return fault;
        }
    }
    return null;
}

function prelude(code: Verified, id: StartId, route: RouteId): boolean {
    const run = code.exits(id);
    if (run.count === 0) {
        return true;
    }
    const head = code.route(route).first;
    const first = code.exit(code.at(run, 0)).first;
    // A route with no work may resume a saved transfer. Its first
    // crossed scope belongs to the saved route, with no local prefix.
    return head !== null && (first === null || !head.same(first));
}

function work(view: Observations): Actions {
    let kept = createList<Retained>();
    for (let i: uint32 = 0; i < view.code.actionCount(); i += 1) {
        appendRow<Retained>(kept, new Id<Action>(i));
    }
    return new Actions(view.program, view.code, kept, view.selected);
}

function immediate(view: Observations, ready: ReadyTasks, op: OperationId): ImmediateProducer | null {
    const at = ready.at(view.number, op);
    if (at === null) {
        return null;
    }
    const call = proofPoint(view, at.call).node;
    if (!is<ExpressionRef>(call)) {
        throw new Error("Immediate producer has no call expression");
    }
    const n = view.selected.bodies.instances;
    const body: BodyId = at.callee < n ? new Id<InstanceKey>(at.callee) : new Id<ClosureKey>(at.callee - n);
    return new ImmediateProducer(new ExpressionRef(view.owner, call.position), body, at.requiresInlineResume);
}

function visible(view: Observations, point: Point): boolean {
    for (let i: uint32 = 0; i < view.points.count(point); i += 1) {
        if (view.code.reached(view.points.operation(point, i))) {
            return true;
        }
    }
    return false;
}

export class Departures {
    readonly owners: SignalOwners;
    readonly view: borrow<Observations, view>;
    readonly actions: Actions;
    readonly canSuspend: boolean;
    private readonly ready: borrow<ReadyTasks, ready>;
    private readonly outline: Destinations;
    readonly entryCount: uint32;
    private readonly reachability: Reachability;
    private readonly entries: Uint32Vector;
    private readonly growth: Growth;
    private readonly deliveries: Deliveries;
    private readonly leaves: Uint32Vector;
    private readonly valid: boolean;
    readonly conflict: Point | null;

    constructor(view: Observations, ready: ReadyTasks) {
        const code: borrow<Verified> = view.code;
        const blocks = new Outline(code.body);
        const loops = loopOperations(code);
        let leaves = zeros(rowCount(code.body.structure().statements));
        let points = createList<Point | null>();
        const owners = new SignalOwners(code);
        const actions = work(view);
        const flags = new Flags(code, actions, view.initial);
        let conflict: Point | null = null;
        let starts = new Starts(code);
        let entries = new Uint32Vector(code.startCount());
        let failed = zeros(code.actionCount());
        let canSuspend = false;
        let valid = owners.valid && starts.valid;
        let next: uint32 = 0;
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const id = new Id<Start>(i);
            const start = code.start(id);
            const at = start.site;
            const answer = code.answer(id);
            if (view.initial.owner(id) !== null) {
                appendRow<Point | null>(points, null);
                entries.append(next);
                continue;
            }
            const linked = attached(view, blocks, start);
            let point: Point | null = null;
            if (is<FailedEnd>(at)) {
                if (failed.at(at.action.position) !== 0) {
                    valid = false;
                }
                failed.replace(at.action.position, i + 1);
            } else if (resumption(code, id)) {
                // Entered exactly by successful completion of the finalizer.
                // Landings checks the incoming link before any publication.
                point = null;
            } else if (linked !== null) {
                point = owners.point(code, actions, id, linked, blocks);
                if (point === null) {
                    valid = false;
                    if (conflict === null) {
                        conflict = linked;
                    }
                }
            } else {
                valid = false;
            }
            appendRow<Point | null>(points, point);
            entries.append(next);
            if (is<Possible>(answer)) {
                markFinalizers(view, blocks, loops, start, leaves);
                if (is<Suspend>(at) && code.reached(at.operation)) {
                    canSuspend = true;
                }
                next += code.exits(id).count;
                if (prelude(code, id, answer.route)) {
                    next += 1;
                }
            }
        }
        const landings = new Landings(code, points, actions, move(failed), move(flags));
        if (landings.conflict !== null) {
            valid = false;
            if (conflict === null) {
                conflict = landings.conflict;
            }
        }
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const id = new Id<Start>(i);
            const point = rowAt(points, i);
            if (point !== null && !landings.continued(id) && !starts.include(code, actions, point, id)) {
                valid = false;
                if (conflict === null) {
                    conflict = point;
                }
            }
        }
        this.owners = move(owners);
        this.actions = move(actions);
        this.view = view;
        this.ready = ready;
        this.leaves = move(leaves);
        this.outline = new Destinations(move(loops), move(blocks), move(landings), move(starts));
        this.entryCount = next;
        this.entries = move(entries);
        this.reachability = new Reachability(view);
        this.canSuspend = canSuspend;
        this.growth = new Growth(code, view.owner);
        this.deliveries = new Deliveries(view);
        this.valid = valid;
        this.conflict = conflict;
    }

    flags(): borrow<Flags, this> {
        return this.outline.landings.flags;
    }

    entry(start: StartId, position: uint32): EntryKey {
        const code: borrow<Verified> = this.view.code;
        const answer = code.answer(start);
        if (!is<Possible>(answer) || this.view.initial.owner(start) !== null || position > code.exits(start).count) {
            throw new Error("Missing checked cleanup entry");
        }
        const skip = position > 0 && !prelude(code, start, answer.route);
        const n = this.entries.at(start.position) + position;
        return new EntryKey(this.view.owner, skip ? n - 1 : n);
    }

    onward(start: StartId): EntryKey | null {
        const answer = this.view.code.answer(start);
        if (!is<Possible>(answer)) {
            return null;
        }
        const next = this.outline.landings.next(answer.route);
        return next === null ? null : this.entry(next, 0);
    }

    private departure(start: StartId, route: RouteId, shared: boolean): Departure {
        const view: borrow<Observations> = this.view;
        const code: borrow<Verified> = view.code;
        const transfer = code.route(route);
        let crossed = createList<ScopeRef>();
        let step: StartId | null = start;
        while (step !== null) {
            const left = code.exits(step);
            for (let i: uint32 = 0; i < left.count; i += 1) {
                appendRow(crossed, lexical(view, code.exit(code.at(left, i)).scope));
            }
            const answer = code.answer(step);
            step = is<Possible>(answer) ? this.outline.landings.next(answer.route) : null;
        }
        const from = code.start(start);
        const state = context(view, this.outline, shared ? null : from.waiting, shared ? null : from.closing);
        const to = arrival(view, this.outline, route);
        const reason = transfer.reason;
        // The explicit throw escapes to either the caller or the closer.
        // Its own error is delivered in both cases.
        const result =
            shared && is<ClosingBody>(reason) && reason.error !== null
                ? new Pending(new Raise(), view.binding(reason.error), ownedPassing)
                : pending(view, this.outline, reason);
        const key = new Transfer(this.entry(start, 0), result, to);
        return new Departure(key, move(state), move(crossed), resumes(view, this.outline, route, false));
    }

    failure(start: StartId, action: ActionId): Departure | null {
        if (!this.actions.fails(action)) {
            return null;
        }
        const code: borrow<Verified> = this.view.code;
        const id = this.outline.landings.failure(action);
        const answer = code.action(action).failure;
        if (id === null || !is<Possible>(answer) || !is<Possible>(code.answer(start))) {
            throw new Error("Missing failed-end continuation");
        }
        return this.departure(id, answer.route, false);
    }

    private outcome(start: StartId | null, fault: SourceSite | null, shared: boolean): Outcome | null {
        if (start === null) {
            return null;
        }
        const code: borrow<Verified> = this.view.code;
        const answer = code.answer(start);
        if (!is<Possible>(answer)) {
            return new Impossible();
        }
        const at = code.start(start).site;
        if (
            is<Edge>(at) &&
            at.way.same(wayFailed) &&
            !this.view.selected.failures.operation(this.view.program, this.view.number, at.operation)
        ) {
            return new Impossible();
        }
        return new Path(this.departure(start, answer.route, shared), fault);
    }

    replacement(point: Point, context: uint32): EntryKey | null {
        const rows = this.outline.starts.at(point);
        if (context >= rowCount(rows)) {
            return null;
        }
        const id = rowAt(rows, context).replacement;
        if (id === null || !is<Possible>(this.view.code.answer(id))) {
            return null;
        }
        return this.entry(id, 0);
    }

    private outcomes(point: Point, index: uint32, origin: SourceSite, shared: boolean): Outcomes {
        const rows = this.outline.starts.at(point);
        if (rowCount(rows) === 0) {
            const op = this.outline.starts.protect(point);
            const code: borrow<Verified> = this.view.code;
            const wait = op === null ? null : code.at(code.continuations(op), index);
            const closing = wait === null ? null : code.waiting(wait).closing;
            let next = point.phase + 1;
            const count = rowCount(site(this.view, point.node).phases);
            while (next < count && proofOnly(this.view.code, new Point(point.node, next))) {
                next += 1;
            }
            const to = next < count ? new ContinueHere(this.view.point(new Point(point.node, next))) : null;
            return new Outcomes(
                new Completion(to, null, null, false, false),
                new Alternatives(null, null, null, null),
                context(this.view, this.outline, wait, closing),
                null,
                null,
            );
        }
        const row = rowAt(rows, index);
        const from = this.view.code.start(row.first);
        const state = context(this.view, this.outline, shared ? null : from.waiting, shared ? null : from.closing);
        const done = new Completion(
            this.outcome(row.completed, null, shared),
            this.outcome(row.failed, origin, shared),
            this.outcome(row.left, null, shared),
            row.completesReceiver,
            row.conditionalReceiver,
        );
        const choices = new Alternatives(
            this.outcome(row.yes, null, shared),
            this.outcome(row.no, null, shared),
            this.outcome(row.exhausted, null, shared),
            this.outcome(row.closed, null, shared),
        );
        const type = this.delivered(row);
        return new Outcomes(move(done), move(choices), move(state), this.replacement(point, index), type);
    }

    private overrideOperand(expression: ExpressionRef): boolean {
        let at = this.view.points.parent(expression);
        while (is<ExpressionRef>(at)) {
            at = this.view.points.parent(at);
        }
        const row = rowAt(this.view.code.body.structure().statements, at.position);
        return is<ReturnValue<Child>>(row.kind) || is<ThrowValue<Child>>(row.kind);
    }

    private delivered(row: AlternativesAt): TypeId | null {
        const id = row.left === null ? row.completed : row.left;
        if (id === null) {
            return null;
        }
        const site = this.view.code.start(id).site;
        return is<Edge>(site) ? this.deliveries.at(this.view, proofPoint(this.view, site.operation), id) : null;
    }

    private sameDelivery(groups: List<AlternativesAt>): boolean {
        const first = rowAt(groups, 0);
        const type = this.delivered(first);
        for (let i: uint32 = 1; i < rowCount(groups); i += 1) {
            const row = rowAt(groups, i);
            if (
                row.completesReceiver !== first.completesReceiver ||
                row.conditionalReceiver !== first.conditionalReceiver ||
                !sameTypeId(type, this.delivered(row))
            ) {
                return false;
            }
        }
        return true;
    }

    private cases(at: Point, origin: SourceSite): Outcomes | List<Outcomes> {
        const groups = this.outline.starts.at(at);
        const op = this.outline.starts.protect(at);
        if (op !== null) {
            const run = this.view.code.continuations(op);
            if (run.count === 1) {
                return this.outcomes(at, 0, origin, false);
            }
            let waits = createList<Outcomes>();
            for (let i: uint32 = 0; i < run.count; i += 1) {
                appendRow(waits, this.outcomes(at, i, origin, false));
            }
            return move(waits);
        }
        const n = rowCount(groups);
        const agrees = n === 1 || (n > 1 && this.sameDelivery(groups));
        if (agrees && rowAt(groups, 0).left !== null && commonLeave(this.view.code, this.outline.landings, groups)) {
            return this.outcomes(at, 0, origin, true);
        }
        const node = at.node;
        const local =
            agrees &&
            rowAt(groups, 0).completed !== null &&
            n > 1 &&
            commonLocal(this.view.code, this.outline.landings, groups, false);
        const escapes =
            agrees && rowAt(groups, 0).failed !== null && commonFailure(this.view.code, this.outline.landings, groups);
        if ((local || escapes) && (!is<ExpressionRef>(node) || !this.overrideOperand(node))) {
            return this.outcomes(at, 0, origin, true);
        }
        if (n <= 1) {
            return this.outcomes(at, 0, origin, false);
        }
        if (is<StatementRef>(node)) {
            const code: borrow<Verified> = this.view.code;
            const row = rowAt(code.body.structure().statements, node.position);
            const replacement = replacementOf(row.kind);
            if (
                agrees &&
                replacement !== null &&
                replacement.phase === at.phase &&
                commonReplacement(code, this.outline.landings, groups)
            ) {
                return this.outcomes(at, 0, origin, true);
            }
            const exhaustion = is<Traversal<Child, Pause, Point>>(row.kind) && row.kind.exhausted.phase === at.phase;
            if (agrees && exhaustion && commonLocal(code, this.outline.landings, groups, true)) {
                return this.outcomes(at, 0, origin, true);
            }
        }
        let rows = createList<Outcomes>();
        for (let i: uint32 = 0; i < n; i += 1) {
            appendRow(rows, this.outcomes(at, i, origin, false));
        }
        return move(rows);
    }

    leavesFinalizer(finalizer: StatementRef | null): boolean {
        return finalizer !== null && this.leaves.at(finalizer.position) !== 0;
    }

    entered(node: Occurrence): boolean {
        return this.reachability.entered(node);
    }

    events(node: Occurrence): List<Event> {
        const view: borrow<Observations> = this.view;
        const here = site(view, node);
        const origin = siteOf(view.program, here.origin);
        let rows = createList<Event>();
        for (let i: uint32 = 0; i < rowCount(here.phases); i += 1) {
            const at = new Point(node, i);
            const reachable = view.points.count(at) === 0 ? this.entered(node) : visible(view, at);
            const resumes =
                reachable &&
                resumesWaiting(view.code, this.outline.landings, this.actions, at, this.outline.starts.at(at));
            const source = new EventSite(view.point(at), rowAt(here.phases, i), origin, reachable, resumes);
            appendRow(rows, new Event(source, checkAt(view, at), this.cases(at, origin), this.growth.at(at)));
        }
        return move(rows);
    }

    private frames(id: OperationId, point: Point): List<Resumption> {
        const rows = this.outline.starts.at(point);
        const code: borrow<Verified> = this.view.code;
        let results = createList<Resumption>();
        for (let i: uint32 = 0; i < code.frameRowCount(); i += 1) {
            const frame = code.frameRow(new Id<Frame>(i));
            if (!frame.point.same(id)) {
                continue;
            }
            const close = frame.close;
            for (let j: uint32 = 0; j < rowCount(rows); j += 1) {
                const closed = rowAt(rows, j).closed;
                if (closed !== null && closed.same(close)) {
                    appendRow(results, this.view.resumption(frame, j));
                    break;
                }
            }
        }
        return move(results);
    }

    private cancellable(point: Point): boolean {
        const rows = this.outline.starts.at(point);
        for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
            const closed = rowAt(rows, i).closed;
            if (closed !== null && is<Possible>(this.view.code.answer(closed))) {
                return true;
            }
        }
        return false;
    }

    private pause(id: OperationId, at: Point, pending: Point, resume: Point): Suspension {
        const view: borrow<Observations> = this.view;
        const point = view.point(at);
        const next = view.point(resume);
        const op = view.code.body.row(id).operation;
        const now = is<Await>(op) ? immediate(view, this.ready, id) : null;
        const positions = new PausePoints(point, next, view.point(pending), next);
        return new Suspension(positions, now, this.cancellable(at), this.frames(id, at));
    }

    suspension(pause: Pause): Suspension {
        // Advance owns a request. Its pause records the place to save before
        // delivery, while the request carries the item, error and exhausted exits.
        let point = pause.suspend;
        const node = point.node;
        if (is<StatementRef>(node)) {
            const tree = this.view.code.body.structure();
            const kind: borrow<NodeKind> = rowAt(tree.statements, node.position).kind;
            if (is<Traversal<Child, Pause, Point>>(kind)) {
                point = kind.request;
            }
        }
        for (let i: uint32 = 0; i < this.view.points.count(point); i += 1) {
            const id = this.view.points.operation(point, i);
            const op = this.view.code.body.row(id).operation;
            if (is<Await | Yield>(op) || (is<Advance>(op) && is<Produce>(op.item) && op.item.waits)) {
                return this.pause(id, point, pause.suspend, pause.resume);
            }
        }
        throw new Error("Missing operation at a suspension point");
    }

    initial(): Suspension | null {
        const allOperations = this.view.code.body.operationCount();
        for (let i: uint32 = 0; i < allOperations; i += 1) {
            const op = new Id<OperationRow>(i);
            if (is<StartProducer>(this.view.code.body.row(op).operation)) {
                const point = proofPoint(this.view, op);
                return this.pause(op, point, point, point);
            }
        }
        return null;
    }

    private matches(frame: Frame, row: AlternativesAt): boolean {
        const close = row.closed;
        if (close === null || !close.same(frame.close)) {
            return false;
        }
        const code: borrow<Verified> = this.view.code;
        for (let i: uint32 = 0; i < frame.deliveries.count; i += 1) {
            const delivery = code.delivery(code.at(frame.deliveries, i));
            const start = delivery.kind.same(frameError)
                ? row.failed
                : delivery.kind.same(frameExhausted)
                  ? row.exhausted
                  : row.completed;
            if (start === null || !start.same(delivery.start)) {
                return false;
            }
        }
        return true;
    }

    complete(): boolean {
        if (!this.valid || !coversSignals(this.view.code)) {
            return false;
        }
        const code: borrow<Verified> = this.view.code;
        for (let i: uint32 = 0; i < code.frameRowCount(); i += 1) {
            const frame = code.frameRow(new Id<Frame>(i));
            const point = proofPoint(this.view, frame.point);
            const rows = this.outline.starts.at(point);
            let found = false;
            for (let j: uint32 = 0; j < rowCount(rows); j += 1) {
                if (this.matches(frame, rowAt(rows, j))) {
                    if (found) {
                        return false;
                    }
                    found = true;
                }
            }
            if (!found) {
                return false;
            }
        }
        return true;
    }
}
