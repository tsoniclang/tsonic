import { Graph } from "../../../base/order/graph.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Edge, wayCompleted, wayFailed, wayNo, wayYes, wayLeft } from "../../../core/bodies/edge.js";
import { type ExpressionKind, Coalesce, Conditional, ShortCircuit } from "../../../core/bodies/expressions.js";
import type { Child, OpenQuotation, OpenScalar, Pause } from "../../../core/bodies/links.js";
import {
    type Action,
    type ClosingId,
    Empty,
    FailedEnd,
    Finalizer,
    Handler,
    Possible,
    Replace,
    ResumeWaiting,
    type Route,
    Select,
    type RouteId,
    Shorten,
    Start,
    type SupportId,
    type StartId,
    Suspend,
    type WaitingId,
} from "../../../core/bodies/release.js";
import {
    type StatementKind,
    Sequence,
    Store,
    Protected,
    Branch,
    Choose,
    Loop,
    Traversal,
} from "../../../core/bodies/statements.js";
import {
    ExpressionRef,
    type Occurrence,
    Point,
    ProofOnly,
    StatementRef,
    sameNode,
} from "../../../core/bodies/structure.js";
import {
    Advance,
    Await,
    Choose as Decision,
    Scope,
    BreakExit,
    ContinueExit,
    Leave,
    Loop as Repeat,
    Protect,
    ReturnExit,
    Yield,
} from "../../../core/operations/control.js";
import { type OperationId, OperationRow } from "../../../core/operations/operation.js";
import { blocksOf, Cursor as ProofCursor } from "../../../core/bodies/walk.js";
import { CaptureSlot, InputSlot } from "../../../core/storage/slot.js";
import { slotOf, type Subject, type Verified } from "../../../core/bodies/verified.js";
import { Call, type Target } from "../../../core/operations/call.js";
import { Bound } from "../../../core/operations/compute.js";
import { Write } from "../../../core/operations/transfer.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../../platform/list.js";
import type { LoopId } from "../../../core/storage/marks.js";
import type { Outline } from "../../rows/outline.js";
import type { Actions } from "./exits.js";
import type { Landings } from "./signals.js";
import type { Observations } from "./observations.js";

// A literal or a place may need no operation. A linked but excluded
// operation is different evidence and cannot inherit its parent's entry.
const absent: uint32 = 0;
const excluded: uint32 = 1;
const reached: uint32 = 2;

function taken(view: Observations, decision: Point | null, yes: boolean): uint32 {
    if (decision === null) {
        throw new Error("Missing operand decision");
    }
    const way = yes ? wayYes : wayNo;
    for (let i: uint32 = 0; i < view.points.count(decision); i += 1) {
        const starts = view.code.starts(view.points.operation(decision, i));
        for (let j: uint32 = 0; j < starts.count; j += 1) {
            const id = view.code.at(starts, j);
            const edge = view.code.start(id).site;
            if (is<Edge>(edge) && edge.way.same(way) && is<Possible>(view.code.answer(id))) {
                return reached;
            }
        }
    }
    return excluded;
}

function operand(view: Observations, child: ExpressionRef, parent: Occurrence): uint32 {
    const tree = view.code.body.structure();
    if (is<ExpressionRef>(parent)) {
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
            tree.expressions,
            parent.position,
        ).kind;
        if (is<Conditional<Child>>(kind) && child.position !== kind.test.expression.position) {
            return taken(view, kind.test.decision, child.position === kind.yes.expression.position);
        }
        if (is<ShortCircuit<Child>>(kind) && child.position === kind.right.expression.position) {
            return taken(view, kind.left.decision, !kind.decisive);
        }
        if (is<Coalesce<Child>>(kind) && child.position === kind.fallback.expression.position) {
            return taken(view, kind.left.decision, false);
        }
    } else {
        const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, parent.position).kind;
        if (is<Store<Child>>(kind) && kind.condition !== null && child.position === kind.value.expression.position) {
            return taken(view, kind.condition.decision, kind.condition.when);
        }
    }
    return absent;
}

function sequences(view: Observations, statements: mut<Uint32Vector>): void {
    const tree = view.code.body.structure();
    statements.replace(tree.root.position, reached);
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, i).kind;
        if (!is<Sequence>(kind)) {
            continue;
        }
        // An uninitialized declaration shares a control position with
        // the following work. It emits no proof operation of its own.
        let next = statements.at(i);
        for (let j = rowCount(kind.children); j !== 0; j -= 1) {
            const child = rowAt(kind.children, j - 1).position;
            if (statements.at(child) === absent) {
                statements.replace(child, next);
            } else {
                next = statements.at(child);
            }
        }
    }
}

export function protect(view: Observations, id: OperationId): StatementRef {
    const node = view.code.body.structure().link(id).point.node;
    if (!is<StatementRef>(node)) {
        throw new Error("Finalizer has no enclosing statement");
    }
    return node;
}

// A decision can accept the test at its own point. The operation there
// already joins its alternatives. A failing arm alone cannot cut the join.
function interrupt(view: Observations, child: ExpressionRef, cuts: mut<Uint32Vector>, offset: uint32): void {
    let current = child;
    while (true) {
        const parent = view.points.parent(current);
        if (is<ExpressionRef>(parent) && operand(view, current, parent) !== absent) {
            return;
        }
        const input = view.points.edge(current);
        const take = input.take;
        const local = sameNode(take.node, parent);
        if (!local && !is<ExpressionRef>(parent)) {
            return;
        }
        const position = is<ExpressionRef>(parent) ? offset + parent.position : parent.position;
        const prior = cuts.at(position);
        const start: uint32 = local ? take.phase + 1 : 1;
        if (prior === 0 || prior > start) {
            cuts.replace(position, start);
        }
        // A second cut on this owner cannot change its own handoff.
        if (prior !== 0 || !is<ExpressionRef>(parent)) {
            return;
        }
        current = parent;
    }
}

// Absence, exclusion, entry without completion, or a completed path.
// Multiple lowered operations can witness a single semantic phase.
const completed: uint32 = 3;

function evidence(view: Observations, at: Point): uint32 {
    const count = view.points.count(at);
    if (count === 0) {
        return absent;
    }
    let result = excluded;
    for (let i: uint32 = 0; i < count; i += 1) {
        const id = view.points.operation(at, i);
        if (view.code.reached(id)) {
            if (view.code.completes(id)) {
                return completed;
            }
            result = reached;
        }
    }
    return result;
}

// Each marked block carries the offer through its containing operation once.
// The next sibling can be separated by a whole subtree. Only the first and
// last blocks can be identified directly, leaving the handler between them.
function markOffer(
    view: Observations,
    blocks: Outline,
    id: OperationId,
    marked: mut<Uint32Vector>,
    parts: mut<Uint32Vector>,
): void {
    let block = blocks.spot(id).block;
    while (block !== 0 && marked.at(block) === 0) {
        marked.replace(block, 1);
        const owner = new Id<OperationRow>(blocks.owner(block) - 1);
        if (is<Protect>(view.code.body.row(owner).operation)) {
            const node = protect(view, owner);
            const row = rowAt(view.code.body.structure().statements, node.position);
            if (!is<Protected>(row.kind)) {
                throw new Error("Missing protected statement for an offer");
            }
            const handler = row.kind.handler;
            const finalizer = row.kind.finalizer;
            if (blocks.inside(owner) === block) {
                parts.replace(row.kind.body.position, 1);
            } else if (finalizer !== null && blocks.last(block)) {
                parts.replace(finalizer.position, 1);
            } else if (handler !== null) {
                parts.replace(handler.body.position, 1);
            } else {
                throw new Error("Missing handler for an offer");
            }
        }
        block = blocks.spot(owner).block;
    }
}

export class Reachability {
    private readonly loops: Uint32Vector;
    private crossed: Uint32Vector;
    private readonly cuts: Uint32Vector;
    private readonly statements: Uint32Vector;
    private readonly expressions: Uint32Vector;

    private readonly offered: Uint32Vector;

    constructor(view: Observations, blocks: Outline) {
        const tree = view.code.body.structure();
        let marked = zeros(blocks.count());
        let offered = zeros(rowCount(tree.statements));
        let loops = zeros(view.code.body.loopCount());
        let statements = zeros(rowCount(tree.statements));
        let expressions = zeros(rowCount(tree.expressions));
        // Each occurrence advances at most twice, even for a deep operand chain.
        const allOperations = view.code.body.operationCount();
        for (let i: uint32 = 0; i < allOperations; i += 1) {
            const id = new Id<OperationRow>(i);
            const op = view.code.body.row(id).operation;
            if (is<Repeat>(op)) {
                loops.replace(op.mark.position, i + 1);
            }
            const mark = view.code.reached(id) ? reached : excluded;
            if (mark === reached && is<Yield>(op)) {
                markOffer(view, blocks, id, marked, offered);
            }
            let node = tree.link(id).point.node;
            while (is<ExpressionRef>(node) && expressions.at(node.position) < mark) {
                expressions.replace(node.position, mark);
                node = view.points.parent(node);
            }
            if (!is<ExpressionRef>(node) && statements.at(node.position) < mark) {
                statements.replace(node.position, mark);
            }
        }
        sequences(view, statements);
        let pending = new Uint32Vector(rowCount(tree.expressions));
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            let node: Occurrence = new ExpressionRef(tree.owner, i);
            while (is<ExpressionRef>(node) && expressions.at(node.position) === absent) {
                const parent = view.points.parent(node);
                const choice = operand(view, node, parent);
                if (choice !== absent) {
                    expressions.replace(node.position, choice);
                    break;
                }
                pending.append(node.position);
                node = parent;
            }
            const mark = is<ExpressionRef>(node) ? expressions.at(node.position) : statements.at(node.position);
            while (pending.count() !== 0) {
                expressions.replace(pending.pop(), mark);
            }
        }
        const offset = statements.count();
        let cuts = zeros(offset + expressions.count());
        for (let i: uint32 = 0; i < expressions.count(); i += 1) {
            const child = new ExpressionRef(tree.owner, i);
            if (expressions.at(i) !== reached) {
                const parent = view.points.parent(child);
                if (is<StatementRef>(parent) && operand(view, child, parent) === excluded) {
                    interrupt(view, child, cuts, offset);
                }
                continue;
            }
            const count = rowCount(rowAt(tree.expressions, i).site.phases);
            for (let j: uint32 = 0; j < count; j += 1) {
                if (evidence(view, new Point(child, j)) === reached) {
                    interrupt(view, child, cuts, offset);
                    break;
                }
            }
        }
        this.offered = move(offered);
        this.cuts = move(cuts);
        this.loops = move(loops);
        this.crossed = zeros(offset);
        this.statements = move(statements);
        this.expressions = move(expressions);
    }

    entered(node: Occurrence): boolean {
        const mark = is<ExpressionRef>(node) ? this.expressions.at(node.position) : this.statements.at(node.position);
        return mark === reached;
    }

    phases(view: Observations, node: Occurrence, count: uint32): Uint32Vector {
        const position = is<ExpressionRef>(node) ? this.statements.count() + node.position : node.position;
        const cut = this.cuts.at(position);
        let continuing = this.entered(node);
        let flags = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (i + 1 === cut) {
                continuing = false;
            }
            const link = evidence(view, new Point(node, i));
            if (link === absent ? continuing : link >= reached) {
                flags.replace(i, 1);
            }
            if (link >= reached) {
                continuing = link === completed;
            }
        }
        return move(flags);
    }

    loop(id: LoopId): OperationId {
        const index = this.loops.at(id.position);
        if (index === 0) {
            throw new Error("Missing loop destination in selected body");
        }
        return new Id<OperationRow>(index - 1);
    }

    // Only an originating leave can displace the transfer of a running
    // finalizer. An exit to a loop within it leaves that transfer pending.
    cross(this: mut<Reachability>, view: Observations, blocks: Outline, start: Start): void {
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
            target = this.loop(exit.loop);
        } else if (is<ContinueExit>(exit)) {
            target = this.loop(exit.loop);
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
            this.crossed.replace(row.kind.finalizer.position, 1);
            at = active.parent;
        }
    }

    offers(part: StatementRef | null): boolean {
        return part !== null && this.offered.at(part.position) !== 0;
    }

    leaves(finalizer: StatementRef | null): boolean {
        return finalizer !== null && this.crossed.at(finalizer.position) !== 0;
    }
}

export function proofOnly(code: Verified, point: Point): boolean {
    const tree = code.body.structure();
    const node = point.node;
    if (is<ExpressionRef>(node)) {
        return is<ProofOnly>(rowAt(rowAt(tree.expressions, node.position).site.phases, point.phase));
    }
    return is<ProofOnly>(rowAt(rowAt(tree.statements, node.position).site.phases, point.phase));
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

// A Protect is entered at its linked point. A normal exit from the
// body or handler, including through a finalizer, completes at after.
export function completionPoint(code: Verified, id: OperationId): Point {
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

function inputLoan(code: Verified, subject: Subject): boolean {
    const slot = slotOf(code, subject);
    if (slot === null) {
        return false;
    }
    const row = code.body.slot(slot);
    return is<InputSlot | CaptureSlot>(row.role) && !row.content.owned();
}

// Only live rights extend the loan. Tracing every maker would follow
// independent copies back to their input, including the entry homes.
function needsInput(code: Verified, prefix: Uint32Vector): boolean {
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (prefix.at(id.position) !== 0) {
            continue;
        }
        const uses = code.uses(id);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = code.use(code.at(uses, i));
            if (inputLoan(code, use.subject)) {
                return true;
            }
            for (let j: uint32 = 0; j < use.support.count; j += 1) {
                let next: SupportId | null = code.at(use.support, j);
                while (next !== null) {
                    const right = code.support(next);
                    if (inputLoan(code, right.backing)) {
                        return true;
                    }
                    next = right.needsParent ? right.parent : null;
                }
            }
        }
    }
    return false;
}

// Mark each reached pause and its enclosing operations once. A completed
// region can stay in the eager prefix even if it branches or repeats.
function pausingRegions(view: Observations): Uint32Vector {
    const code: borrow<Verified> = view.code;
    let marked = zeros(code.body.operationCount());
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const start = new Id<Start>(i);
        const at = code.start(start).site;
        if (!is<Suspend>(at) || !code.reached(at.operation) || !is<Possible>(code.answer(start))) {
            continue;
        }
        let op = at.operation;
        while (marked.at(op.position) === 0) {
            marked.replace(op.position, 1);
            const parent = view.homes.outline.owner(view.homes.outline.spot(op).block);
            if (parent === 0) {
                break;
            }
            op = new Id<OperationRow>(parent - 1);
        }
    }
    return move(marked);
}

// The test scope and the choice it controls are siblings in the proof.
// Use the named decision to include both arms in the statement boundary.
function pausingChoice(view: Observations, marks: Uint32Vector, point: Point | null): boolean {
    if (point === null) {
        return false;
    }
    for (let i: uint32 = 0; i < view.points.count(point); i += 1) {
        if (marks.at(view.points.operation(point, i).position) !== 0) {
            return true;
        }
    }
    return false;
}

// Walk reached operations in evaluation order. In a region without a
// possible suspension every reached subtree is on the prefix side.
export function taskPrefix(view: Observations): StatementRef | Point | null {
    const code: borrow<Verified> = view.code;
    const tree = code.body.structure();
    const marks = pausingRegions(view);
    let prefix = zeros(code.body.operationCount());
    let pending = createList<ProofCursor>();
    appendRow(pending, new ProofCursor(code.body.root, 0));
    while (rowCount(pending) !== 0) {
        const cursor = popRow(pending);
        const id = cursor.current(code.body);
        if (id === null) {
            continue;
        }
        appendRow(pending, cursor.next());
        if (!code.reached(id)) {
            continue;
        }
        const point = tree.link(id).point;
        const node = point.node;
        const pauses = marks.at(id.position) !== 0;
        if (is<StatementRef>(node)) {
            const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, node.position).kind;
            if (
                (pauses && is<Choose<Child> | Loop<Child> | Traversal<Child, Pause, Point> | Protected>(kind)) ||
                (is<Branch<Child>>(kind) && pausingChoice(view, marks, kind.test.decision))
            ) {
                return needsInput(code, prefix) ? null : new StatementRef(view.owner, node.position);
            }
        }
        const op = code.body.row(id).operation;
        if (pauses && is<Decision | Await>(op)) {
            return needsInput(code, prefix) ? null : view.point(point);
        }
        prefix.replace(id.position, 1);
        if (is<Scope>(op)) {
            appendRow(pending, new ProofCursor(op.body, 0));
        } else if (is<Decision | Repeat | Protect | Advance>(op)) {
            const children = blocksOf(op);
            for (let i = rowCount(children); i !== 0; i -= 1) {
                appendRow(pending, new ProofCursor(rowAt(children, i - 1), 0));
            }
        }
    }
    return null;
}

export function closings(view: Observations, first: ClosingId | null): List<Point> {
    let rows = createList<Point>();
    let at = first;
    while (at !== null) {
        const item = view.code.closing(at);
        appendRow(rows, view.point(view.code.body.structure().link(item.point).point));
        at = item.outer;
    }
    return move(rows);
}

export function prelude(code: Verified, id: StartId, route: RouteId): boolean {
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

export function selectedStart(view: Observations, start: Start): boolean {
    const site = start.site;
    return (
        !is<Edge>(site) ||
        !site.way.same(wayFailed) ||
        view.selected.failures.operation(view.program, view.number, site.operation)
    );
}

// In outline order a child follows its parent. Inside a finalizer the
// incoming wait itself is the dependency, even if a catch surrounds it.
function enclosingHandlers(code: Verified, blocks: Outline): Uint32Vector {
    let handlers = zeros(blocks.count());
    for (let i: uint32 = 1; i < blocks.count(); i += 1) {
        const owner = new Id<OperationRow>(blocks.owner(i) - 1);
        const operation = code.body.row(owner).operation;
        if (is<Protect>(operation) && blocks.inside(owner) !== i) {
            if (operation.finalizer === null || !blocks.last(i)) {
                handlers.replace(i, owner.position + 1);
            }
        } else {
            const outer = handlers.at(blocks.spot(owner).block);
            handlers.replace(i, outer);
        }
    }
    return move(handlers);
}

function startBlock(blocks: Outline, start: Start): uint32 {
    const site = start.site;
    if (is<Edge>(site)) {
        return blocks.spot(site.operation).block;
    }
    if (is<Suspend>(site)) {
        return blocks.spot(site.operation).block;
    }
    if (is<Replace>(site)) {
        return blocks.spot(site.write).block;
    }
    if (is<Shorten>(site)) {
        return blocks.spot(site.call).block;
    }
    return is<Empty>(site) ? site.block.position : 0;
}

class CatchEntries {
    private contexts: PairIndex;
    private entries: PairIndex;

    constructor() {
        this.contexts = new PairIndex();
        this.entries = new PairIndex();
    }

    node(
        this: mut<CatchEntries>,
        links: mut<Graph>,
        protect: uint32,
        wait: WaitingId | null,
        close: ClosingId | null,
    ): uint32 {
        const n = this.contexts.count();
        const context =
            this.contexts.insert(wait === null ? 0 : wait.position + 1, close === null ? 0 : close.position + 1, n) ??
            n;
        const next = links.count();
        const known = this.entries.insert(protect, context, next);
        if (known !== null) {
            return known;
        }
        links.addNode();
        return next;
    }
}

// A checked failure that disappeared at selection cannot enter a finalizer.
// Interior starts, continuations and failed ends only run through their incoming transfer.
export function selectedWaits(view: Observations, actions: Actions, landings: Landings): Uint32Vector {
    const code: borrow<Verified> = view.code;
    const routes = code.waitingCount();
    if (routes === 0) {
        return zeros(0);
    }
    const steps = routes + code.routeCount();
    let links = new Graph(steps + code.actionCount());
    const blocks: borrow<Outline> = view.homes.outline;
    const handlers = enclosingHandlers(code, blocks);
    let catches = new CatchEntries();
    const root = links.count();
    links.addNode();
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const answer = code.answer(id);
        const start = code.start(id);
        if (
            !is<Possible>(answer) ||
            is<FailedEnd>(start.site) ||
            landings.continued(id) ||
            view.homes.initial.owner(id) !== null ||
            !selectedStart(view, start)
        ) {
            continue;
        }
        const route = routes + answer.route.position;
        const waiting = start.waiting;
        const handler = handlers.at(startBlock(blocks, start));
        const origin =
            handler !== 0
                ? catches.node(links, handler - 1, waiting, start.closing)
                : waiting === null
                  ? root
                  : waiting.position;
        links.connect(origin, route);
    }
    for (let i: uint32 = 0; i < code.routeCount(); i += 1) {
        const id = new Id<Route>(i);
        const route = code.route(id);
        const from = routes + i;
        const first = route.first;
        if (first !== null) {
            links.connect(from, steps + first.position);
        }
        const next = landings.next(id);
        const to = route.to;
        if (next !== null) {
            const answer = code.answer(next);
            if (is<Possible>(answer)) {
                links.connect(from, routes + answer.route.position);
            }
        } else if (is<Handler>(to)) {
            const context = code.arrival(id);
            const catchAt = catches.node(links, to.protect.position, context.waiting, context.closing);
            links.connect(from, catchAt);
        } else if (is<Finalizer>(to)) {
            links.connect(from, to.waiting.position);
            links.connect(to.waiting.position, routes + code.waiting(to.waiting).resume.position);
        } else if (is<ResumeWaiting>(to)) {
            links.connect(from, routes + code.waiting(to.waiting).resume.position);
        }
    }
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const id = new Id<Action>(i);
        const action = code.action(id);
        const from = steps + i;
        const next = action.then;
        if (next !== null) {
            links.connect(from, steps + next.position);
        }
        const work = action.work;
        if (is<Select>(work)) {
            const yes = work.yes;
            const no = work.no;
            if (yes !== null) {
                links.connect(from, steps + yes.position);
            }
            if (no !== null) {
                links.connect(from, steps + no.position);
            }
        }
        const failure = action.failure;
        if (is<Possible>(failure) && actions.fails(id)) {
            links.connect(from, routes + failure.route.position);
        }
    }
    let live = zeros(links.count());
    live.replace(root, 1);
    links.spread(live);
    let waits = new Uint32Vector(routes);
    for (let i: uint32 = 0; i < routes; i += 1) {
        waits.append(live.at(i));
    }
    return move(waits);
}
