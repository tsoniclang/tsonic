import { Id } from "../../../base/identity/id.js";
import { zeros, Uint32Vector } from "../../../base/identity/uint32-vector.js";
import {
    Edge,
    wayClosed,
    wayCompleted,
    wayEnded,
    wayFailed,
    wayLeft,
    wayNo,
    wayYes,
} from "../../../core/bodies/edge.js";
import type { Child, Pause, Site } from "../../../core/bodies/links.js";
import {
    type Action,
    type ActionId,
    AfterLoop,
    type ClosingId,
    Completed,
    type Destination,
    Empty,
    EnterBody,
    FailedEnd,
    Finalizer,
    First,
    type FlagId,
    type Frame,
    frameError,
    frameExhausted,
    Handler,
    LoopBody,
    LoopStep,
    Next,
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
    Loop as Repeat,
    Produce,
    Start as StartProducer,
    Yield,
} from "../../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import type { BodyId, ClosureKey, InstanceKey } from "../../../core/storage/key.js";
import type { LoopId, ScopeId } from "../../../core/storage/marks.js";
import type { Operand, Place } from "../../../core/storage/place.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import { type Fault, faultConversionRange, arithmeticFault } from "../../../types/domains/operators.js";
import { ownedPassing, type TypeId } from "../../../types/rows/type-rows.js";
import { Outline } from "../../rows/outline.js";
import { siteOf, type SourceSite } from "../../rows/program.js";
import type { ReadyTasks } from "../selection/ready.js";
import { Deliveries } from "./delivery.js";
import {
    Alternatives,
    AlwaysCheck,
    type Arrival,
    BoundCheck,
    type BoundPolicy,
    BreakTo,
    CatchAt,
    Change,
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
    Guard,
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
import { SignalOwners, carriesWork, coversSignals } from "./signals.js";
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

function same(left: Start, right: Start): boolean {
    const a = left.waiting;
    const b = right.waiting;
    const c = left.closing;
    const d = right.closing;
    return (a === null ? b === null : b !== null && a.same(b)) && (c === null ? d === null : d !== null && c.same(d));
}

class AlternativesAt {
    readonly first: StartId;
    completed: StartId | null;
    failed: StartId | null;
    left: StartId | null;
    yes: StartId | null;
    no: StartId | null;
    exhausted: StartId | null;
    closed: StartId | null;
    replacement: StartId | null;

    constructor(first: StartId) {
        this.first = first;
        this.completed = null;
        this.failed = null;
        this.left = null;
        this.yes = null;
        this.no = null;
        this.exhausted = null;
        this.closed = null;
        this.replacement = null;
    }

    include(this: mut<AlternativesAt>, code: Verified, actions: Actions, id: StartId): boolean {
        let prior: StartId | null = null;
        const at = code.start(id).site;
        if (is<Replace>(at) || is<Shorten>(at)) {
            prior = this.replacement;
            this.replacement = id;
        } else if (is<Edge>(at)) {
            const way = at.way;
            if (way.same(wayCompleted)) {
                prior = this.completed;
                this.completed = id;
            } else if (way.same(wayFailed)) {
                prior = this.failed;
                this.failed = id;
            } else if (way.same(wayLeft)) {
                prior = this.left;
                this.left = id;
            } else if (way.same(wayYes)) {
                prior = this.yes;
                this.yes = id;
            } else if (way.same(wayNo)) {
                prior = this.no;
                this.no = id;
            } else if (way.same(wayEnded)) {
                prior = this.exhausted;
                this.exhausted = id;
            } else if (way.same(wayClosed)) {
                prior = this.closed;
                this.closed = id;
            }
        } else if (is<EnterBody | Empty>(at)) {
            prior = this.completed;
            this.completed = id;
        }
        if (prior !== null && carriesWork(code, actions, prior)) {
            return false;
        }
        if (prior !== null && is<Edge>(at)) {
            const earlier = code.start(prior).site;
            // Several internal operations can finish at one phase. A
            // repeated signal of the same operation has no second owner.
            if (is<Edge>(earlier) && (at.same(earlier) || at.way.same(wayFailed))) {
                return false;
            }
        }
        return true;
    }
}

class Starts {
    readonly offsets: Uint32Vector;
    private rows: List<List<AlternativesAt>>;
    private readonly expressions: uint32;

    constructor(view: Observations) {
        const tree = view.code.body.structure();
        const n = rowCount(tree.statements);
        this.expressions = n;
        let first = new Uint32Vector(n + rowCount(tree.expressions));
        let rows = createList<List<AlternativesAt>>();
        for (let i: uint32 = 0; i < n + rowCount(tree.expressions); i += 1) {
            first.append(rowCount(rows));
            const count =
                i < n
                    ? rowCount(rowAt(tree.statements, i).site.phases)
                    : rowCount(rowAt(tree.expressions, i - n).site.phases);
            for (let j: uint32 = 0; j < count; j += 1) {
                appendRow(rows, createList<AlternativesAt>());
            }
        }
        this.offsets = move(first);
        this.rows = move(rows);
    }

    position(point: Point): uint32 {
        const node = point.node;
        const number = is<StatementRef>(node) ? node.position : this.expressions + node.position;
        return this.offsets.at(number) + point.phase;
    }

    at(point: Point): borrow<List<AlternativesAt>, this> {
        return rowAt(this.rows, this.position(point));
    }

    include(this: mut<Starts>, code: Verified, actions: Actions, at: Point, id: StartId): boolean {
        const index = this.position(at);
        let rows: mut<List<AlternativesAt>> = editRow(this.rows, index);
        for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
            if (same(code.start(rowAt(rows, i).first), code.start(id))) {
                return editRow(rows, i).include(code, actions, id);
            }
        }
        let item = new AlternativesAt(id);
        const valid = item.include(code, actions, id);
        appendRow(rows, move(item));
        return valid;
    }
}

function proofPoint(view: Observations, op: OperationId): Point {
    return view.code.body.structure().link(op).point;
}

function replacementPoint(view: Observations, write: OperationId): Point {
    const point = proofPoint(view, write);
    const node = point.node;
    if (is<StatementRef>(node)) {
        const kind: borrow<NodeKind> = rowAt(view.code.body.structure().statements, node.position).kind;
        if (is<Store<Child>>(kind)) {
            return kind.replace;
        }
        if (is<Update<Child>>(kind)) {
            return kind.replace;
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

function guard(view: Observations, id: FlagId): Guard {
    return new Guard(lexical(view, view.code.flag(id).scope), id.position);
}

function changes(exits: Departures, id: StartId): List<Change> {
    let rows = createList<Change>();
    const ids = exits.flags.changes(id);
    for (let i: uint32 = 0; i < ids.count(); i += 1) {
        const item = exits.view.code.change(ids.at(i));
        const unless = item.unless;
        appendRow(
            rows,
            new Change(guard(exits.view, item.flag), item.value, unless === null ? null : guard(exits.view, unless)),
        );
    }
    return move(rows);
}

function emptyPoint(view: Observations, outline: Destinations, number: uint32): Point {
    const tree = view.code.body.structure();
    const parent = outline.blocks.owner(number);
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

function attached(view: Observations, outline: Destinations, start: Start): Point | null {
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

class Destinations {
    readonly blocks: Outline;
    private readonly loops: Uint32Vector;

    constructor(code: Verified) {
        this.blocks = new Outline(code.body);
        let loops = zeros(code.body.loopCount());
        const allOperations = code.body.operationCount();
        for (let i: uint32 = 0; i < allOperations; i += 1) {
            const op = code.body.row(new Id<OperationRow>(i)).operation;
            if (is<Repeat>(op)) {
                loops.replace(op.mark.position, i + 1);
            }
        }
        this.loops = move(loops);
    }

    loop(view: Observations, loop: LoopId): Point {
        const index = this.loops.at(loop.position);
        if (index === 0) {
            throw new Error("Missing loop destination in selected body");
        }
        return proofPoint(view, new Id<OperationRow>(index - 1));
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
            return view.point(new Point(row.kind.body, 0));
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

function arrival(view: Observations, outline: Destinations, to: Destination): Arrival {
    if (is<First>(to)) {
        const block = view.code.block(to.block);
        const at =
            block.count === 0
                ? emptyPoint(view, outline, to.block.position)
                : proofPoint(view, view.code.body.operation(block, 0));
        return view.point(at);
    }
    if (is<Next>(to)) {
        return view.point(proofPoint(view, to.operation));
    }
    if (is<Completed>(to)) {
        return view.point(proofPoint(view, to.operation));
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
            return new FinalizeAt(new StatementRef(view.owner, row.kind.finalizer.position));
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
        const to = view.code.route(at).to;
        if (include || i !== 0) {
            appendRow(rows, arrival(view, outline, to));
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
            new Waiting(point, pending(view, outline, item.reason), move(after), closings(view, item.closing)),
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
                operand(view, op.length),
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
    readonly view: borrow<Observations, view>;
    readonly actions: Actions;
    readonly flags: Flags;
    readonly canSuspend: boolean;
    private readonly ready: borrow<ReadyTasks, ready>;
    private readonly outline: Destinations;
    private readonly starts: Starts;
    private readonly entries: Uint32Vector;
    private readonly failed: Uint32Vector;
    private readonly growth: Growth;
    private readonly deliveries: Deliveries;
    private readonly valid: boolean;
    readonly conflict: Point | null;

    constructor(view: Observations, ready: ReadyTasks) {
        const code: borrow<Verified> = view.code;
        const outline = new Destinations(code);
        const owners = new SignalOwners(code);
        const actions = work(view);
        let conflict: Point | null = null;
        let starts = new Starts(view);
        let entries = new Uint32Vector(code.startCount());
        let failed = zeros(code.actionCount());
        let canSuspend = false;
        let valid = true;
        let next: uint32 = 0;
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const id = new Id<Start>(i);
            const start = code.start(id);
            const at = start.site;
            const answer = code.answer(id);
            const linked = attached(view, outline, start);
            if (is<FailedEnd>(at)) {
                if (failed.at(at.action.position) !== 0) {
                    valid = false;
                }
                failed.replace(at.action.position, i + 1);
            } else if (linked !== null) {
                const point = owners.point(code, actions, id, linked, outline.blocks);
                if (point === null || !starts.include(code, actions, point, id)) {
                    valid = false;
                    if (conflict === null) {
                        conflict = linked;
                    }
                }
            } else {
                valid = false;
            }
            entries.append(next);
            if (is<Possible>(answer)) {
                if (is<Suspend>(at) && code.reached(at.operation)) {
                    canSuspend = true;
                }
                next += code.exits(id).count;
                if (prelude(code, id, answer.route)) {
                    next += 1;
                }
            }
        }
        this.flags = new Flags(code, actions);
        this.actions = move(actions);
        this.view = view;
        this.ready = ready;
        this.outline = move(outline);
        this.entries = move(entries);
        this.starts = move(starts);
        this.failed = move(failed);
        this.canSuspend = canSuspend;
        this.growth = new Growth(code, view.owner);
        this.deliveries = new Deliveries(view);
        this.valid = valid;
        this.conflict = conflict;
    }

    entry(start: StartId, position: uint32): EntryKey {
        const code: borrow<Verified> = this.view.code;
        const answer = code.answer(start);
        if (!is<Possible>(answer) || position > code.exits(start).count) {
            throw new Error("Missing checked cleanup entry");
        }
        const skip = position > 0 && !prelude(code, start, answer.route);
        const n = this.entries.at(start.position) + position;
        return new EntryKey(this.view.owner, skip ? n - 1 : n);
    }

    private departure(start: StartId, route: RouteId): Departure {
        const view: borrow<Observations> = this.view;
        const code: borrow<Verified> = view.code;
        const transfer = code.route(route);
        const left = code.exits(start);
        let crossed = createList<ScopeRef>();
        for (let i: uint32 = 0; i < left.count; i += 1) {
            appendRow(crossed, lexical(view, code.exit(code.at(left, i)).scope));
        }
        const from = code.start(start);
        const state = context(view, this.outline, from.waiting, from.closing);
        const to = arrival(view, this.outline, transfer.to);
        const key = new Transfer(this.entry(start, 0), pending(view, this.outline, transfer.reason), to);
        return new Departure(
            key,
            move(state),
            move(crossed),
            changes(this, start),
            resumes(view, this.outline, route, false),
        );
    }

    failure(start: StartId, action: ActionId): Departure | null {
        if (!this.actions.fails(action)) {
            return null;
        }
        const code: borrow<Verified> = this.view.code;
        const id = this.failed.at(action.position);
        const answer = code.action(action).failure;
        if (id === 0 || !is<Possible>(answer) || !is<Possible>(code.answer(start))) {
            throw new Error("Missing failed-end continuation");
        }
        return this.departure(new Id<Start>(id - 1), answer.route);
    }

    private outcome(start: StartId | null, fault: SourceSite | null): Outcome | null {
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
        return new Path(this.departure(start, answer.route), fault);
    }

    replacement(point: Point, context: uint32): EntryKey | null {
        const rows = this.starts.at(point);
        if (context >= rowCount(rows)) {
            return null;
        }
        const id = rowAt(rows, context).replacement;
        if (id === null || !is<Possible>(this.view.code.answer(id))) {
            return null;
        }
        return this.entry(id, 0);
    }

    private outcomes(point: Point, index: uint32, origin: SourceSite): Outcomes {
        const rows = this.starts.at(point);
        if (rowCount(rows) === 0) {
            const next = point.phase + 1;
            const to =
                next < rowCount(site(this.view, point.node).phases)
                    ? new ContinueHere(this.view.point(new Point(point.node, next)))
                    : null;
            return new Outcomes(
                new Completion(to, null, null),
                new Alternatives(null, null, null, null),
                context(this.view, this.outline, null, null),
                null,
                null,
            );
        }
        const row = rowAt(rows, index);
        const from = this.view.code.start(row.first);
        const state = context(this.view, this.outline, from.waiting, from.closing);
        const done = new Completion(
            this.outcome(row.completed, null),
            this.outcome(row.failed, origin),
            this.outcome(row.left, null),
        );
        const choices = new Alternatives(
            this.outcome(row.yes, null),
            this.outcome(row.no, null),
            this.outcome(row.exhausted, null),
            this.outcome(row.closed, null),
        );
        const delivery = row.left === null ? row.completed : row.left;
        const type = delivery === null ? null : this.deliveries.at(this.view, point, delivery);
        return new Outcomes(move(done), move(choices), move(state), this.replacement(point, index), type);
    }

    private cases(at: Point, origin: SourceSite): Outcomes | List<Outcomes> {
        const n = rowCount(this.starts.at(at));
        if (n <= 1) {
            return this.outcomes(at, 0, origin);
        }
        let rows = createList<Outcomes>();
        for (let i: uint32 = 0; i < n; i += 1) {
            appendRow(rows, this.outcomes(at, i, origin));
        }
        return move(rows);
    }

    events(node: Occurrence): List<Event> {
        const view: borrow<Observations> = this.view;
        const here = site(view, node);
        const origin = siteOf(view.program, here.origin);
        let rows = createList<Event>();
        for (let i: uint32 = 0; i < rowCount(here.phases); i += 1) {
            const at = new Point(node, i);
            const reachable = visible(view, at) || view.points.count(at) === 0;
            const source = new EventSite(view.point(at), rowAt(here.phases, i), origin, reachable);
            appendRow(
                rows,
                new Event(source, checkAt(view, at), createList<Change>(), this.cases(at, origin), this.growth.at(at)),
            );
        }
        return move(rows);
    }

    private frames(id: OperationId, point: Point): List<Resumption> {
        const rows = this.starts.at(point);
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
        const rows = this.starts.at(point);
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
            const rows = this.starts.at(point);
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
