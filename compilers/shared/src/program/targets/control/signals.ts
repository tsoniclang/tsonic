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
import {
    type ActionId,
    Completed,
    Context,
    Empty,
    EnterBody,
    Finalizer,
    First,
    Waiting,
    type WaitingId,
    LoopBody,
    LoopStep,
    AfterLoop,
    Next,
    Possible,
    Replace,
    ResumeWaiting,
    Route,
    type RouteId,
    Shorten,
    Start,
    type StartId,
} from "../../../core/bodies/release.js";
import type { Child, Pause, Site } from "../../../core/bodies/links.js";
import {
    Branch,
    Evaluate,
    Loop,
    Protected,
    Sequence,
    Store,
    Traversal,
    Update,
} from "../../../core/bodies/statements.js";
import {
    ExpressionRef,
    type Occurrence,
    Point,
    ProofOnly,
    samePoint,
    StatementRef,
} from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { Call } from "../../../core/operations/call.js";
import { Bound } from "../../../core/operations/compute.js";
import { Leave, Loop as Repeat, Protect, Scope } from "../../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import { Borrow, Move, Write } from "../../../core/operations/transfer.js";
import {
    Error,
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { Outline } from "../../rows/outline.js";
import { Breaking, Normal } from "../../../core/bodies/ways.js";
import type { Flags } from "./flags.js";
import { type Actions, sameEscape, sameExit } from "./exits.js";

// Specialization can turn a conversion on the same statement into a write.
export function replacementAt(code: Verified, point: Point): Point | null {
    const node = point.node;
    if (!is<StatementRef>(node)) {
        return null;
    }
    const row = rowAt(code.body.structure().statements, node.position);
    if (is<Store<Child>>(row.kind)) {
        return samePoint(row.kind.install, point) ? row.kind.replace : null;
    }
    return is<Update<Child>>(row.kind) && samePoint(row.kind.install, point) ? row.kind.replace : null;
}

export function proofOnly(code: Verified, point: Point): boolean {
    const tree = code.body.structure();
    const node = point.node;
    if (is<ExpressionRef>(node)) {
        return is<ProofOnly>(rowAt(rowAt(tree.expressions, node.position).site.phases, point.phase));
    }
    return is<ProofOnly>(rowAt(rowAt(tree.statements, node.position).site.phases, point.phase));
}

export function carriesWork(code: Verified, actions: Actions, id: StartId): boolean {
    const answer = code.answer(id);
    if (!is<Possible>(answer)) {
        return false;
    }
    const head = code.route(answer.route).first;
    return head !== null && actions.suffix(head);
}

// The final operation inside a round need not belong to the traversal.
// Its scope owner distinguishes release of an item from leaving the loop.
function loopExit(code: Verified, outline: Outline, scope: ScopeId): Point | null {
    const owner = outline.owner(outline.scope(scope));
    if (owner === 0) {
        return null;
    }
    const id = new Id<OperationRow>(owner - 1);
    const op = code.body.row(id).operation;
    const tree = code.body.structure();
    const node = tree.link(id).point.node;
    if (!is<Scope>(op) || !op.mark.same(scope) || is<ExpressionRef>(node)) {
        return null;
    }
    const statement = rowAt(tree.statements, node.position);
    const parent = outline.owner(outline.spot(id).block);
    if (parent !== 0) {
        const outer = new Id<OperationRow>(parent - 1);
        if (is<Repeat>(code.body.row(outer).operation)) {
            const loop = tree.link(outer).point.node;
            if (!is<ExpressionRef>(loop) && loop.position === node.position) {
                return is<Traversal<Child, Pause, Point>>(statement.kind) ? statement.kind.onContinue : null;
            }
        }
    }
    if (is<Loop<Child>>(statement.kind)) {
        return statement.kind.onBreak;
    }
    if (is<Traversal<Child, Pause, Point>>(statement.kind)) {
        return statement.kind.onBreak;
    }
    return null;
}

// A Protect is entered at its linked point. A normal exit from the
// body or handler, including through a finalizer, completes at after.
function completionPoint(code: Verified, id: OperationId): Point {
    const tree = code.body.structure();
    const linked = tree.link(id).point;
    const node = linked.node;
    if (is<StatementRef>(node) && is<Protect>(code.body.row(id).operation)) {
        const row = rowAt(tree.statements, node.position);
        if (is<Protected>(row.kind)) {
            return row.kind.after;
        }
    }
    return linked;
}

// An operation can finish a statement and exit a surrounding scope at
// the same time. The start carries the exact scopes, even for a final
// declaration whose last operation only groups expression temporaries.
export class SignalOwners {
    readonly valid: boolean;
    private readonly sequences: Uint32Vector;

    constructor(code: Verified) {
        const tree = code.body.structure();
        let sequences = zeros(code.body.scopeCount());
        let valid = true;
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const row = rowAt(tree.statements, i);
            if (is<Sequence>(row.kind)) {
                const proof = rowAt(tree.scopes, row.kind.scope.position).proof;
                // Specialization represents empty arms with the root scope.
                // Entering an arm must not reinitialize the root.
                if (i !== tree.root.position && proof.same(code.body.rootScope)) {
                    continue;
                }
                if (sequences.at(proof.position) !== 0) {
                    valid = false;
                }
                sequences.replace(proof.position, i + 1);
            }
        }
        this.sequences = move(sequences);
        this.valid = valid;
    }

    enter(code: Verified, scope: ScopeId): Point | null {
        const number = this.sequences.at(scope.position);
        if (number === 0) {
            return null;
        }
        const row = rowAt(code.body.structure().statements, number - 1);
        return is<Sequence>(row.kind) ? row.kind.enter : null;
    }

    point(code: Verified, actions: Actions, flags: Flags, id: StartId, linked: Point, outline: Outline): Point | null {
        const site = code.start(id).site;
        const tree = code.body.structure();
        if (
            is<Edge>(site) &&
            is<Borrow | Move>(code.body.row(site.operation).operation) &&
            proofOnly(code, linked) &&
            (carriesWork(code, actions, id) || flags.changes(id).count() !== 0)
        ) {
            return null;
        }
        if (is<Edge>(site) && site.way.same(wayCompleted) && is<Protect>(code.body.row(site.operation).operation)) {
            return completionPoint(code, site.operation);
        }
        if (is<Empty>(site) || (is<Edge>(site) && site.way.same(wayCompleted))) {
            const run = code.exits(id);
            for (let i: uint32 = 0; i < run.count; i += 1) {
                const exit = code.exit(code.at(run, i));
                const number = this.sequences.at(exit.scope.position);
                if (number === 0) {
                    if (proofOnly(code, linked) && carriesWork(code, actions, id)) {
                        const loop = loopExit(code, outline, exit.scope);
                        if (loop !== null) {
                            return loop;
                        }
                    }
                    continue;
                }
                const row = rowAt(tree.statements, number - 1);
                if (!is<Sequence>(row.kind) || proofOnly(code, row.kind.fallthrough)) {
                    return null;
                }
                return row.kind.fallthrough;
            }
        }
        if (proofOnly(code, linked) && carriesWork(code, actions, id)) {
            return null;
        }
        return linked;
    }
}

// Validate the link in the opposite direction as well. A missing failure
// cannot be represented as a phase on which failure is inapplicable.
export function coversSignals(code: Verified): boolean {
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (proofOnly(code, code.body.structure().link(id).point) && (is<Call | Write | Bound>(op) || code.fails(id))) {
            return false;
        }
        const run = code.starts(id);
        let complete = false;
        let failed = false;
        for (let i: uint32 = 0; i < run.count; i += 1) {
            const at = code.start(code.at(run, i)).site;
            if (is<Edge>(at)) {
                if (!at.operation.same(id)) {
                    return false;
                }
                complete = complete || at.way.same(wayCompleted);
                failed = failed || at.way.same(wayFailed);
            }
        }
        if (
            (!complete && code.completes(id)) ||
            (!failed && code.fails(id) && !is<Leave>(code.body.row(id).operation))
        ) {
            return false;
        }
    }
    return true;
}

function same(left: Start, right: Start): boolean {
    return arrives(left, new Context(right.waiting, right.closing));
}

export class AlternativesAt {
    readonly first: StartId;
    completed: StartId | null;
    failed: StartId | null;
    left: StartId | null;
    yes: StartId | null;
    no: StartId | null;
    exhausted: StartId | null;
    closed: StartId | null;
    replacement: StartId | null;
    completesReceiver: boolean;
    conditionalReceiver: boolean;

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
        this.completesReceiver = false;
        this.conditionalReceiver = false;
    }

    include(this: mut<AlternativesAt>, code: Verified, actions: Actions, id: StartId): boolean {
        if (code.completesReceiver(id)) {
            if (this.completesReceiver) {
                return false;
            }
            this.completesReceiver = true;
            this.conditionalReceiver = code.conditionalReceiver(id);
        }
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

export class Starts {
    readonly valid: boolean;
    private readonly finalizers: Uint32Vector;
    private readonly contexts: Uint32Vector;
    private readonly offsets: Uint32Vector;
    private rows: List<List<AlternativesAt>>;
    private readonly expressions: uint32;

    constructor(code: Verified) {
        const tree = code.body.structure();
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

        // Each finalizer entry has its own ordered run. Distinct waits
        // can have identical visible contexts, so retain their identities.
        const count = code.waitingCount();
        let finalizers = zeros(count === 0 ? 0 : rowCount(rows));
        let contexts = zeros(count);
        let valid = true;
        for (let i: uint32 = 0; i < count; i += 1) {
            if (contexts.at(i) !== 0) {
                continue;
            }
            const op = code.waiting(new Id<Waiting>(i)).protect;
            const node = tree.link(op).point.node;
            if (!is<StatementRef>(node)) {
                valid = false;
                break;
            }
            const owner = rowAt(tree.statements, node.position);
            if (!is<Protected>(owner.kind) || owner.kind.finalizer === null) {
                valid = false;
                break;
            }
            const body = owner.kind.finalizer;
            const row = rowAt(tree.statements, body.position);
            if (!is<Sequence>(row.kind) || proofOnly(code, row.kind.enter)) {
                valid = false;
                break;
            }
            const entry = first.at(body.position) + row.kind.enter.phase;
            if (finalizers.at(entry) !== 0) {
                valid = false;
                break;
            }
            finalizers.replace(entry, op.position + 1);
            const run = code.continuations(op);
            for (let j: uint32 = 0; j < run.count; j += 1) {
                const id = code.at(run, j);
                if (contexts.at(id.position) !== 0 || !code.waiting(id).protect.same(op)) {
                    valid = false;
                }
                contexts.replace(id.position, j + 1);
            }
            if (contexts.at(i) === 0) {
                valid = false;
                break;
            }
        }
        this.finalizers = move(finalizers);
        this.contexts = move(contexts);
        this.valid = valid;
        this.offsets = move(first);
        this.rows = move(rows);
    }

    protect(point: Point): OperationId | null {
        const op: uint32 = this.finalizers.count() === 0 ? 0 : this.finalizers.at(this.position(point));
        return op === 0 ? null : new Id<OperationRow>(op - 1);
    }

    context(id: WaitingId): uint32 {
        const value = this.contexts.at(id.position);
        if (value === 0) {
            throw new Error("Missing finalizer entry");
        }
        return value - 1;
    }

    private position(point: Point): uint32 {
        const node = point.node;
        const number = is<StatementRef>(node) ? node.position : this.expressions + node.position;
        return this.offsets.at(number) + point.phase;
    }

    at(point: Point): borrow<List<AlternativesAt>, this> {
        return rowAt(this.rows, this.position(point));
    }

    include(this: mut<Starts>, code: Verified, actions: Actions, at: Point, id: StartId): boolean {
        if (code.conditionalReceiver(id) && !code.completesReceiver(id)) {
            return false;
        }
        if (code.completesReceiver(id)) {
            const node = at.node;
            if (!is<StatementRef>(node) || !is<Possible>(code.answer(id))) {
                return false;
            }
            const site = code.start(id).site;
            if (is<EnterBody>(site)) {
                const tree = code.body.structure();
                const row = rowAt(tree.statements, node.position);
                if (
                    !is<Sequence>(row.kind) ||
                    node.position !== tree.root.position ||
                    row.kind.enter.phase !== at.phase
                ) {
                    return false;
                }
            } else if (!is<Edge>(site) || !site.way.same(wayCompleted) || replacementAt(code, at) === null) {
                return false;
            }
        }
        if (this.protect(at) !== null) {
            return false;
        }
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

export class Landing implements ImplicitlyCopyable {
    readonly route: RouteId;
    readonly point: Point | null;

    constructor(route: RouteId, point: Point | null) {
        this.route = route;
        this.point = point;
    }
}

function arrives(start: Start, at: Context): boolean {
    const left = start.waiting;
    const right = at.waiting;
    const a = start.closing;
    const b = at.closing;
    return (
        (left === null ? right === null : right !== null && left.same(right)) &&
        (a === null ? b === null : b !== null && a.same(b))
    );
}

export function completed(code: Verified, op: OperationId, at: Context): StartId | null {
    const run = code.starts(op);
    let found: StartId | null = null;
    for (let i: uint32 = 0; i < run.count; i += 1) {
        const id = code.at(run, i);
        const start = code.start(id);
        const edge = start.site;
        if (is<Edge>(edge) && edge.way.same(wayCompleted) && arrives(start, at)) {
            if (found !== null) {
                return null;
            }
            found = id;
        }
    }
    return found;
}

export function resumption(code: Verified, id: StartId): boolean {
    const at = code.start(id).site;
    const answer = code.answer(id);
    return (
        is<Edge>(at) &&
        at.way.same(wayCompleted) &&
        is<Possible>(answer) &&
        is<ResumeWaiting>(code.route(answer.route).to) &&
        proofOnly(code, code.body.structure().link(at.operation).point)
    );
}

function publicEntry(code: Verified, node: Occurrence, from: uint32): Point {
    const tree = code.body.structure();
    const site: borrow<Site> = is<ExpressionRef>(node)
        ? rowAt(tree.expressions, node.position).site
        : rowAt(tree.statements, node.position).site;
    for (let i = from; i < rowCount(site.phases); i += 1) {
        if (!is<ProofOnly>(rowAt(site.phases, i))) {
            return new Point(node, i);
        }
    }
    // Preserve the invalid point for the common publication check.
    return new Point(node, from);
}

export function roundEntry(code: Verified, loop: Loop<Child>): Point {
    const test = loop.test;
    return publicEntry(code, test !== null && !loop.testAfterBody ? test.expression : loop.body, 0);
}

function entrance(code: Verified, op: OperationId): Point | OperationId {
    const tree = code.body.structure();
    let id = op;
    const allOperations = code.body.operationCount();
    for (let i: uint32 = 0; i < allOperations; i += 1) {
        const point = tree.link(id).point;
        if (!proofOnly(code, point)) {
            return point;
        }
        const node = point.node;
        const operation = code.body.row(id).operation;
        if (is<Borrow | Move>(operation)) {
            if (!code.completes(id) && code.starts(id).count === 0) {
                return publicEntry(code, node, point.phase);
            }
            return id;
        }
        if (is<StatementRef>(node)) {
            const row = rowAt(tree.statements, node.position);
            if (is<Sequence>(row.kind)) {
                return row.kind.enter;
            }
            if (is<Scope>(operation) && operation.body.count === 0) {
                if (is<Branch<Child>>(row.kind)) {
                    return publicEntry(code, row.kind.test.expression, 0);
                }
                if (is<Evaluate<Child>>(row.kind)) {
                    return publicEntry(code, row.kind.value.expression, 0);
                }
            }
            if (is<Repeat>(operation) && is<Loop<Child>>(row.kind)) {
                return roundEntry(code, row.kind);
            }
            if (is<Repeat>(operation) && is<Traversal<Child, Pause, Point>>(row.kind)) {
                return row.kind.request;
            }
        }
        if (is<Scope>(operation) && operation.body.count !== 0) {
            id = code.body.operation(operation.body, 0);
            continue;
        }
        return new Point(node, 0);
    }
    return tree.link(op).point;
}

// A route may be shared. Only a unique preceding start can establish
// that a named completion belongs to the same public occurrence.
function sourceStarts(code: Verified): Uint32Vector {
    let sources = zeros(code.routeCount());
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const answer = code.answer(new Id<Start>(i));
        if (is<Possible>(answer)) {
            const at = answer.route.position;
            const old = sources.at(at);
            sources.replace(at, old === 0 ? i + 1 : code.startCount() + 1);
        }
    }
    return move(sources);
}

function consecutive(code: Verified, points: List<Point | null>, number: uint32, step: StartId): boolean {
    if (number === 0 || number > code.startCount() || number === step.position + 1) {
        return false;
    }
    const previous = new Id<Start>(number - 1);
    const left = code.start(previous);
    const right = code.start(step);
    const a = left.site;
    const b = right.site;
    if (
        !is<Edge>(a) ||
        !is<Edge>(b) ||
        !a.way.same(wayCompleted) ||
        a.operation.same(b.operation) ||
        !same(left, right)
    ) {
        return false;
    }
    const x = rowAt(points, previous.position);
    const y = rowAt(points, step.position);
    return x !== null && y !== null && samePoint(x, y);
}

// An empty arm can have the same point as the operation that chose it.
// Follow First(block) through Empty(block) back to Completed(operation).
// The common completion remains a separate signal on that point.
function enteringArm(code: Verified, points: List<Point | null>, id: StartId): RouteId | null {
    const start = code.start(id);
    const site = start.site;
    if (!is<Empty>(site)) {
        return null;
    }
    const answer = code.answer(id);
    const point = rowAt(points, id.position);
    if (!is<Possible>(answer) || point === null) {
        return null;
    }
    const exit = code.route(answer.route);
    const to = exit.to;
    if (!is<Normal>(exit.reason) || !is<Completed>(to) || !samePoint(point, completionPoint(code, to.operation))) {
        return null;
    }
    const run = code.starts(to.operation);
    for (let i: uint32 = 0; i < run.count; i += 1) {
        const arm = code.at(run, i);
        const edge = code.start(arm).site;
        if (!is<Edge>(edge) || (!edge.way.same(wayYes) && !edge.way.same(wayNo))) {
            continue;
        }
        const incoming = code.answer(arm);
        if (is<Possible>(incoming) && arrives(start, code.arrival(incoming.route))) {
            const route = code.route(incoming.route);
            const first = route.to;
            if (is<Normal>(route.reason) && is<First>(first) && first.block.same(site.block)) {
                return incoming.route;
            }
        }
    }
    return null;
}

// Resolve forwarding chains once. A new public occurrence stops the
// chain even when no end runs there.
function terminals(code: Verified, links: Uint32Vector): Uint32Vector {
    const count = links.count();
    let result = zeros(count);
    let trail = new Uint32Vector(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        let at = i;
        while (result.at(at) === 0 && links.at(at) !== 0) {
            result.replace(at, count + 1);
            trail.append(at);
            const id = new Id<Start>(links.at(at) - 1);
            const answer = code.answer(id);
            if (!is<Possible>(answer)) {
                return zeros(0);
            }
            at = answer.route.position;
        }
        if (result.at(at) > count) {
            return zeros(0);
        }
        if (result.at(at) === 0) {
            result.replace(at, at + 1);
        }
        const last = result.at(at);
        while (trail.count() !== 0) {
            result.replace(trail.pop(), last);
        }
    }
    return move(result);
}

export class Landings {
    private readonly targets: List<Point | null>;
    private readonly links: Uint32Vector;
    private readonly last: Uint32Vector;
    readonly flags: Flags;
    private readonly continuations: Uint32Vector;
    private readonly failed: Uint32Vector;
    readonly conflict: Point | null;

    constructor(
        code: Verified,
        points: List<Point | null>,
        actions: Actions,
        failed: owned<Uint32Vector>,
        flags: owned<Flags>,
    ) {
        let targets = createList<Point | null>();
        let links = zeros(code.routeCount());
        const sources = sourceStarts(code);
        let named = zeros(code.startCount());
        let linked = zeros(code.startCount());
        let conflict: Point | null = null;
        for (let i: uint32 = 0; i < code.routeCount(); i += 1) {
            const id = new Id<Route>(i);
            const to = code.route(id).to;
            let target: Point | null = null;
            let forward: OperationId | null = null;
            if (is<Finalizer>(to)) {
                const incoming = code.arrival(id);
                const saved = code.waiting(to.waiting);
                const close = saved.closing;
                const live = incoming.closing;
                if (
                    incoming.waiting === null ||
                    !incoming.waiting.same(to.waiting) ||
                    (close === null ? live !== null : live === null || !close.same(live))
                ) {
                    conflict = code.body.structure().link(saved.protect).point;
                }
            } else if (is<Next | First>(to)) {
                let first: OperationId | null = null;
                if (is<Next>(to)) {
                    first = to.operation;
                } else {
                    const block = code.block(to.block);
                    if (block.count > 0) {
                        first = code.body.operation(block, 0);
                    }
                }
                if (first !== null) {
                    const at = entrance(code, first);
                    if (is<Point>(at)) {
                        target = at;
                    } else {
                        forward = at;
                        target = code.body.structure().link(at).point;
                    }
                }
            } else if (is<Completed>(to)) {
                const point = completionPoint(code, to.operation);
                target = point;
                if (proofOnly(code, point)) {
                    forward = to.operation;
                }
            }
            if (forward !== null) {
                const step = completed(code, forward, code.arrival(id));
                if (step !== null) {
                    const actual = rowAt(points, step.position);
                    const answer = code.answer(step);
                    const chain =
                        actual !== null &&
                        !proofOnly(code, actual) &&
                        is<Normal>(code.route(id).reason) &&
                        consecutive(code, points, sources.at(i), step);
                    if (actual !== null && !proofOnly(code, actual) && !chain) {
                        target = actual;
                        named.replace(step.position, 1);
                    } else if (
                        is<Possible>(answer) &&
                        is<Normal>(code.route(answer.route).reason) &&
                        (chain ||
                            resumption(code, step) ||
                            (!carriesWork(code, actions, step) && flags.changes(step).count() === 0))
                    ) {
                        target = null;
                        links.replace(i, step.position + 1);
                        linked.replace(step.position, 1);
                    }
                }
            }
            if (target !== null && proofOnly(code, target) && conflict === null) {
                conflict = target;
            }
            appendRow<Point | null>(targets, target);
        }
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const id = new Id<Start>(i);
            const arm = enteringArm(code, points, id);
            if (arm !== null) {
                if (links.at(arm.position) !== 0 || code.completesReceiver(id) || code.conditionalReceiver(id)) {
                    conflict = rowAt(points, i);
                    break;
                }
                links.replace(arm.position, i + 1);
                linked.replace(i, 1);
            }
            if (linked.at(i) !== 0 && named.at(i) !== 0) {
                conflict = rowAt(points, i);
                break;
            }
            if (linked.at(i) === 0 && resumption(code, id)) {
                const at = code.start(id).site;
                if (is<Edge>(at)) {
                    conflict = code.body.structure().link(at.operation).point;
                    break;
                }
            }
        }
        const last = terminals(code, links);
        if (last.count() !== code.routeCount()) {
            conflict = new Point(code.body.structure().root, 0);
        }
        this.targets = move(targets);
        this.links = move(links);
        this.last = move(last);
        this.flags = move(flags);
        this.continuations = move(linked);
        this.failed = move(failed);
        this.conflict = conflict;
    }

    failure(action: ActionId): StartId | null {
        const number = this.failed.at(action.position);
        return number === 0 ? null : new Id<Start>(number - 1);
    }

    sameWork(code: Verified, left: StartId, right: StartId): boolean {
        return sameExit(code, this.failed, this.flags, left, right);
    }

    next(route: RouteId): StartId | null {
        const n = this.links.at(route.position);
        return n === 0 ? null : new Id<Start>(n - 1);
    }

    continued(id: StartId): boolean {
        return this.continuations.at(id.position) !== 0;
    }

    changes(id: StartId): boolean {
        return this.flags.changes(id).count() !== 0;
    }

    at(route: RouteId): Landing {
        const i = this.last.at(route.position) - 1;
        return new Landing(new Id<Route>(i), rowAt(this.targets, i));
    }
}

function sameTarget(code: Verified, a: Landing, b: Landing): boolean {
    const x = a.point;
    const y = b.point;
    if (x !== null || y !== null) {
        return x !== null && y !== null && samePoint(x, y);
    }
    const left = code.route(a.route).to;
    const right = code.route(b.route).to;
    if (is<LoopStep>(left)) {
        return is<LoopStep>(right) && left.loop.same(right.loop);
    }
    if (is<LoopBody>(left)) {
        return is<LoopBody>(right) && left.loop.same(right.loop);
    }
    if (is<AfterLoop>(left)) {
        return is<AfterLoop>(right) && left.loop.same(right.loop);
    }
    return is<First>(left) && is<First>(right) && left.block.same(right.block);
}

function localRoute(route: Route, exhaustion: boolean): boolean {
    if (!exhaustion) {
        return is<Normal>(route.reason);
    }
    const reason = route.reason;
    const to = route.to;
    return is<Breaking>(reason) && is<AfterLoop>(to) && reason.loop.same(to.loop);
}

function localPath(code: Verified, landings: Landings, a: StartId, b: StartId, exhaustion: boolean): boolean {
    let left = a;
    let right = b;
    while (true) {
        const x = code.answer(left);
        const y = code.answer(right);
        if (
            !is<Possible>(x) ||
            !is<Possible>(y) ||
            !localRoute(code.route(x.route), exhaustion) ||
            !localRoute(code.route(y.route), exhaustion) ||
            !landings.sameWork(code, left, right) ||
            !arrives(code.start(left), code.arrival(x.route)) ||
            !arrives(code.start(right), code.arrival(y.route))
        ) {
            return false;
        }
        const u = landings.next(x.route);
        const v = landings.next(y.route);
        if (u === null || v === null) {
            return u === null && v === null && sameTarget(code, landings.at(x.route), landings.at(y.route));
        }
        left = u;
        right = v;
    }
}

export function commonLocal(
    code: Verified,
    landings: Landings,
    rows: List<AlternativesAt>,
    exhaustion: boolean,
): boolean {
    let first: StartId | null = null;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        const id = exhaustion ? row.left : row.completed;
        if (
            id === null ||
            row.failed !== null ||
            (exhaustion ? row.completed !== null : row.left !== null) ||
            row.yes !== null ||
            row.no !== null ||
            row.closed !== null ||
            row.exhausted !== null ||
            row.replacement !== null
        ) {
            return false;
        }
        if (first !== null && !localPath(code, landings, first, id, exhaustion)) {
            return false;
        }
        first = id;
    }
    return first !== null;
}

// A native finally cannot select a saved wait. Check its own completion
// and each intervening scope, stopping at the resumption of that wait.
function unchangedResume(
    code: Verified,
    landings: Landings,
    actions: Actions,
    id: StartId,
    body: StatementRef,
): boolean {
    const incoming = code.start(id);
    const waiting = incoming.waiting;
    if (waiting === null) {
        return false;
    }
    const tree = code.body.structure();
    const owner = tree.link(code.waiting(waiting).protect).point.node;
    if (!is<StatementRef>(owner)) {
        return false;
    }
    const row = rowAt(tree.statements, owner.position);
    if (!is<Protected>(row.kind)) {
        return false;
    }
    const finalizer = row.kind.finalizer;
    if (finalizer === null || finalizer.position !== body.position) {
        return false;
    }
    let current = id;
    while (true) {
        const answer = code.answer(current);
        if (!is<Possible>(answer) || landings.changes(current) || carriesWork(code, actions, current)) {
            return false;
        }
        const route = code.route(answer.route);
        if (!is<Normal>(route.reason)) {
            return false;
        }
        const to = route.to;
        if (is<ResumeWaiting>(to)) {
            return to.waiting.same(waiting);
        }
        const next = landings.next(answer.route);
        if (next === null || !same(incoming, code.start(next))) {
            return false;
        }
        current = next;
    }
}

export function resumesWaiting(
    code: Verified,
    landings: Landings,
    actions: Actions,
    point: Point,
    rows: List<AlternativesAt>,
): boolean {
    const node = point.node;
    if (!is<StatementRef>(node) || rowCount(rows) === 0) {
        return false;
    }
    const row = rowAt(code.body.structure().statements, node.position);
    if (!is<Sequence>(row.kind) || row.kind.fallthrough.phase !== point.phase) {
        return false;
    }
    let possible = false;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const id = rowAt(rows, i).completed;
        if (id === null || !is<Possible>(code.answer(id))) {
            continue;
        }
        if (!unchangedResume(code, landings, actions, id, node)) {
            return false;
        }
        possible = true;
    }
    return possible;
}

export function commonReplacement(code: Verified, landings: Landings, rows: List<AlternativesAt>): boolean {
    let prior: StartId | null = null;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        const id = row.replacement;
        if (
            id === null ||
            row.completed !== null ||
            row.left !== null ||
            row.failed !== null ||
            row.yes !== null ||
            row.no !== null ||
            row.exhausted !== null ||
            row.closed !== null
        ) {
            return false;
        }
        const from = code.start(id);
        const site = from.site;
        if (from.waiting === null || !is<Replace>(site)) {
            return false;
        }
        if (prior !== null) {
            const other = code.start(prior).site;
            if (!is<Replace>(other) || !other.write.same(site.write) || !localPath(code, landings, prior, id, false)) {
                return false;
            }
        }
        prior = id;
    }
    return prior !== null;
}

function equivalent(code: Verified, landings: Landings, previous: StartId | null, id: StartId): boolean {
    const first = previous === null ? id : previous;
    if (!sameEscape(code, first, id)) {
        return false;
    }
    return previous === null || landings.sameWork(code, first, id);
}

export function commonLeave(code: Verified, landings: Landings, rows: List<AlternativesAt>): boolean {
    let first: StartId | null = null;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        const id = row.left;
        if (
            id === null ||
            row.failed !== null ||
            row.completed !== null ||
            row.yes !== null ||
            row.no !== null ||
            row.closed !== null ||
            row.exhausted !== null ||
            row.replacement !== null ||
            !equivalent(code, landings, first, id)
        ) {
            return false;
        }
        first = id;
    }
    return first !== null;
}

export function commonFailure(code: Verified, landings: Landings, rows: List<AlternativesAt>): boolean {
    let prior: StartId | null = null;
    let local: StartId | null = null;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        const failed = row.failed;
        const completed = row.completed;
        if (
            failed === null ||
            row.left !== null ||
            row.yes !== null ||
            row.no !== null ||
            row.closed !== null ||
            row.exhausted !== null ||
            row.replacement !== null ||
            !equivalent(code, landings, prior, failed)
        ) {
            return false;
        }
        const failure = code.start(failed).site;
        if (!is<Edge>(failure) || code.completes(failure.operation) !== (completed !== null)) {
            return false;
        }
        if (completed !== null) {
            const success = code.start(completed).site;
            if (!is<Edge>(success) || !failure.operation.same(success.operation)) {
                return false;
            }
            if (!localPath(code, landings, local === null ? completed : local, completed, false)) {
                return false;
            }
        }
        prior = failed;
        local = completed;
    }
    return prior !== null;
}
