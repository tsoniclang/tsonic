import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { PairIndex } from "../../../src/base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../../src/base/identity/uint32-vector.js";
import type { Body } from "../../../src/core/bodies/body.js";
import { Edge, type EdgeWay, wayCompleted, wayFailed, wayLeft, wayNo, wayYes } from "../../../src/core/bodies/edge.js";
import {
    Action,
    type ActionId,
    descendingIndex,
    EndRemaining,
    FirstStore,
    Flag,
    FlagChange,
    Install,
    type LivePlace,
    Occupied,
    Release,
    Range,
    RemainingParts,
    type ReplacementId,
    reverseDeclaration,
    RunEnd,
    Select,
    Whole,
    type Work,
    AfterLoop,
    type Answer,
    Caller,
    CallerError,
    Completed,
    type Destination,
    Empty,
    EnterBody,
    FailedEnd,
    Finalizer,
    First,
    Handler,
    Impossible,
    LoopBody,
    LoopStep,
    Next,
    Possible,
    Replace,
    ResumeWaiting,
    Route,
    Shorten,
    type Site,
    Start,
    Waiting,
    type WaitingId,
} from "../../../src/core/bodies/release.js";
import {
    Facts,
    OperationFacts,
    Outcome,
    type Use,
    Verified,
    writtenFailurePossible,
} from "../../../src/core/bodies/verified.js";
import { BlockWalk, type Occurrence } from "../../../src/core/bodies/walk.js";
import {
    Breaking,
    Continuing,
    Normal,
    NoSuchOutcome,
    Raising,
    type Reason,
    Returning,
    Value,
    Void,
} from "../../../src/core/bodies/ways.js";
import { storageEnd, MachineTarget, Storage } from "../../../src/core/operations/machine.js";
import { Call, elementUse } from "../../../src/core/operations/call.js";
import {
    BreakExit,
    Choose,
    ContinueExit,
    Leave,
    Loop,
    Protect,
    ReturnExit,
    Scope,
} from "../../../src/core/operations/control.js";
import { type OperationId, OperationRow } from "../../../src/core/operations/operation.js";
import { Write } from "../../../src/core/operations/transfer.js";
import type { Block } from "../../../src/core/storage/block.js";
import { rootScope, type ScopeId, ScopeMark } from "../../../src/core/storage/marks.js";
import { Run, type DirectRows, type VerifiedPool } from "../../../src/core/storage/run.js";
import { localSlot, Slot, type SlotId } from "../../../src/core/storage/slot.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../src/platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../../src/platform/list.js";
import { ownedPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { Groups } from "../../../src/verify/releases/routes.js";
import type { Draft, Piece } from "./bodies.tsonic.js";

// Each fixture specifies the observable ends and flag changes. The block
// tree determines which of those events precede each destination.
class Visit implements ImplicitlyCopyable {
    readonly block: Id<Block>;
    readonly waiting: WaitingId | null;
    readonly scope: ScopeId;

    constructor(block: Id<Block>, waiting: WaitingId | null, scope: ScopeId) {
        this.block = block;
        this.waiting = waiting;
        this.scope = scope;
    }
}

class Event implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly kind: string;
    readonly waiting: WaitingId | null;

    constructor(operation: OperationId, kind: string, waiting: WaitingId | null) {
        this.operation = operation;
        this.kind = kind;
        this.waiting = waiting;
    }

    failed(): Event {
        return new Event(this.operation, "released", this.waiting);
    }
}

class Tail implements ImplicitlyCopyable {
    readonly normal: ActionId | null;
    readonly failure: Route;

    constructor(normal: ActionId | null, failure: Route) {
        this.normal = normal;
        this.failure = failure;
    }
}

function directed(reason: Reason, to: Destination): Route {
    return new Route(reason, null, to);
}

function returning(body: Body, exit: ReturnExit): Returning {
    const slot = exit.value;
    if (slot === null) {
        return new Returning(new Void());
    }
    const row = body.rows.slots.at(slot);
    return new Returning(new Value(slot, row.type, row.content));
}

function leaving(body: Body, op: Leave, error: SlotId): Reason {
    const exit = op.exit;
    if (is<ReturnExit>(exit)) {
        return returning(body, exit);
    }
    if (is<BreakExit>(exit)) {
        return new Breaking(exit.loop);
    }
    if (is<ContinueExit>(exit)) {
        return new Continuing(exit.loop);
    }
    return new Raising(error);
}

class Fixture {
    readonly body: borrow<Body, body>;
    readonly draft: borrow<Draft, draft>;
    readonly error: SlotId;
    facts: Facts;
    private blocks: List<Occurrence>;
    private parents: Uint32Vector;
    private children: PairIndex;
    private pending: List<Visit>;
    private boundaries: Groups<Start>;
    private sites: Groups<Start>;
    private events: List<Event>;

    constructor(body: Body, draft: Draft, error: SlotId) {
        this.body = body;
        this.draft = draft;
        this.error = error;
        this.facts = new Facts(writtenFailurePossible);
        this.blocks = createList<Occurrence>();
        this.parents = zeros(body.operationCount());
        this.children = new PairIndex();
        this.pending = createList<Visit>();
        this.boundaries = new Groups<Start>(body.rows.scopes.count());
        this.sites = new Groups<Start>(body.operationCount());
        this.events = createList<Event>();
    }

    private layout(this: mut<Fixture>): void {
        let walk = new BlockWalk(this.body);
        while (walk.more()) {
            const item = walk.next(this.body);
            const index = this.facts.blocks.add(item.block);
            appendRow(this.blocks, item);
            this.children.insert(item.owner, item.ordinal, index.position);
            for (let i: uint32 = 0; i < item.block.count; i += 1) {
                const id = this.body.rows.operation(item.block, i);
                this.parents.replace(id.position, index.position);
            }
        }
    }

    private child(owner: OperationId, side: uint32): Id<Block> {
        const block = this.children.lookup(owner.position + 1, side);
        if (block === null) {
            throw new Error("No such fixture block");
        }
        return new Id<Block>(block);
    }

    private register(
        this: mut<Fixture>,
        site: Site,
        event: Event,
        path: Route,
        replace: ReplacementId | null,
    ): Id<Start> {
        const start = this.facts.starts.add(new Start(site, event.waiting, null));
        const route = this.facts.routes.add(path);
        this.facts.answers.append(new Possible(route));
        this.facts.replaced.append(replace);
        appendRow(this.events, event);
        return start;
    }

    private action(this: mut<Fixture>, scope: ScopeId, work: Work, tail: Tail, event: Event): ActionId {
        const id = new Id<Action>(this.facts.actions.count());
        let failure: Answer;
        if (is<RunEnd | EndRemaining>(work)) {
            const start = this.register(new FailedEnd(id), event.failed(), tail.failure, null);
            this.boundaries.add(scope.position, start);
            failure = this.facts.answers.at(start);
        } else {
            failure = new Impossible(this.facts.proofs.add(new NoSuchOutcome()));
        }
        return this.facts.actions.add(
            new Action(scope, work, tail.normal, failure, new Run<FlagChange, VerifiedPool>(0, 0)),
        );
    }

    // A failing hook continues through the remaining ends. Its path
    // already contains the suffix of every enclosing selection.
    private sequence(this: mut<Fixture>, group: uint32, scope: ScopeId, rest: Tail, event: Event): ActionId | null {
        if (group === 0) {
            return rest.normal;
        }
        const run: Run<Piece, DirectRows> = rowAt(this.draft.batches, group - 1);
        let tail = rest;
        for (let i = run.count; i > 0; i -= 1) {
            const item: Piece = rowAt(this.draft.pieces, run.first + i - 1);
            let work: Work;
            if (is<Release>(item)) {
                work = new RunEnd(this.facts.releases.add(item));
            } else {
                const selected = new Tail(null, tail.failure);
                const yes = this.sequence(item.yes, scope, selected, event);
                const no = this.sequence(item.no, scope, selected, event);
                work = new Select(new Id<Flag>(item.flag), yes, no);
            }
            const normal = this.action(scope, work, tail, event);
            const failure = tail.failure;
            const alternate = new Tail(failure.first, failure);
            const failed = this.action(scope, work, alternate, event);
            tail = new Tail(normal, new Route(failure.reason, failed, failure.to));
        }
        return tail.normal;
    }

    private group(mark: ScopeId, event: Event): uint32 {
        for (let i: uint32 = 0; i < rowCount(this.draft.exits); i += 1) {
            const end = rowAt(this.draft.exits, i);
            if (end.mark === mark.position && end.operation === event.operation.position && end.event === event.kind) {
                return end.group;
            }
        }
        return 0;
    }

    private failed(this: mut<Fixture>, event: Event, scope: ScopeId, path: Route): Route {
        const work = this.group(scope, new Event(event.operation, "lost", event.waiting));
        const first = this.sequence(work, scope, new Tail(path.first, path), event);
        return new Route(path.reason, first, path.to);
    }

    private atEnd(this: mut<Fixture>, mark: ScopeId, parent: Id<Block> | null, event: Event, path: Route): Route {
        const group = this.group(mark, event);
        if (group === 0) {
            return path;
        }
        const reason = new Raising(this.error);
        const outside =
            parent === null
                ? directed(reason, new CallerError(this.error))
                : this.depart(parent, event.failed(), reason, event.waiting);
        const failure = is<Returning>(path.reason) ? this.failed(event, mark, outside) : outside;
        const work = this.sequence(group, mark, new Tail(path.first, failure), event);
        return new Route(path.reason, work, path.to);
    }

    private scopeOf(block: Id<Block>): ScopeId {
        let here = block.position;
        while (true) {
            const item = rowAt(this.blocks, here);
            if (item.owner === 0) {
                return rootScope();
            }
            const id = new Id<OperationRow>(item.owner - 1);
            const op = this.body.rows.operations.at(id).operation;
            if (is<Scope>(op)) {
                return op.mark;
            }
            here = this.parents.at(id.position);
        }
        throw new Error("Invalid fixture parent");
    }

    private guard(this: mut<Fixture>, block: Id<Block>, event: Event, reason: Reason, active: WaitingId | null): Route {
        const item = rowAt(this.blocks, block.position);
        const id = new Id<OperationRow>(item.owner - 1);
        const op = this.body.rows.operations.at(id).operation;
        if (!is<Protect>(op)) {
            throw new Error("Not a protected block");
        }
        const parent = new Id<Block>(this.parents.at(id.position));
        if (item.ordinal === 0 && is<Raising>(reason) && op.handler !== null) {
            return directed(reason, new Handler(id, op.handler.error));
        }
        if (item.last && op.finalizer !== null) {
            if (active === null) {
                throw new Error("No pending departure");
            }
            if (is<Normal>(reason)) {
                return directed(reason, new ResumeWaiting(active));
            }
            const previous = this.facts.waiting.at(active).parent;
            return this.depart(parent, event, reason, previous);
        }
        // On resumption the finalizer and every waiting transfer it
        // replaced have gone. Later ends see the restored parent.
        const later = op.finalizer === null ? event : new Event(event.operation, event.kind, active);
        const resume = is<Normal>(reason)
            ? directed(reason, new Completed(id))
            : this.depart(parent, later, reason, active);
        if (op.finalizer === null) {
            return resume;
        }
        const route = this.facts.routes.add(resume);
        const saved = this.facts.waiting.add(new Waiting(id, reason, route, active, null));
        const body = this.child(id, op.handler === null ? 1 : 2);
        const scope = this.scopeOf(body);
        appendRow(this.pending, new Visit(body, saved, scope));
        return directed(reason, new Finalizer(saved));
    }

    private depart(
        this: mut<Fixture>,
        block: Id<Block>,
        event: Event,
        reason: Reason,
        active: WaitingId | null,
    ): Route {
        const item = rowAt(this.blocks, block.position);
        if (item.owner === 0) {
            if (is<Breaking>(reason)) {
                return directed(reason, new AfterLoop(reason.loop));
            }
            if (is<Continuing>(reason)) {
                return directed(reason, new LoopStep(reason.loop));
            }
            const caller: Destination = is<Raising>(reason)
                ? new CallerError(this.error)
                : new Caller(is<Returning>(reason) ? reason.result : new Void());
            return this.atEnd(rootScope(), null, event, directed(reason, caller));
        }
        const id = new Id<OperationRow>(item.owner - 1);
        const op = this.body.rows.operations.at(id).operation;
        const parent = new Id<Block>(this.parents.at(id.position));
        if (is<Protect>(op)) {
            return this.guard(block, event, reason, active);
        }
        if (is<Loop>(op)) {
            if (is<Normal>(reason) || (is<Continuing>(reason) && op.mark.same(reason.loop))) {
                return directed(reason, item.ordinal === 0 ? new LoopStep(op.mark) : new LoopBody(op.mark));
            }
            if (is<Breaking>(reason) && op.mark.same(reason.loop)) {
                return directed(reason, new AfterLoop(op.mark));
            }
        }
        const path = is<Normal>(reason)
            ? directed(reason, new Completed(id))
            : this.depart(parent, event, reason, active);
        if (!is<Scope>(op)) {
            return path;
        }
        return this.atEnd(op.mark, parent, event, path);
    }

    private edge(this: mut<Fixture>, id: OperationId, way: EdgeWay, waiting: WaitingId | null, path: Route): void {
        const event = new Event(id, way.label, waiting);
        const start = this.register(new Edge(id, way), event, path, null);
        this.sites.add(id.position, start);
    }

    private replacement(this: mut<Fixture>, here: Visit, id: OperationId, op: Write): void {
        const group: uint32 = id.position < this.draft.previous.count() ? this.draft.previous.at(id.position) : 0;
        const event = new Event(id, "replace", here.waiting);
        const impossible = new Impossible(this.facts.proofs.add(new NoSuchOutcome()));
        const work = new Install(id, op.value, op.place);
        const install = this.facts.actions.add(
            new Action(here.scope, work, null, impossible, new Run<FlagChange, VerifiedPool>(0, 0)),
        );
        let first: ActionId | null = install;
        let occupancy: ReplacementId;
        if (group !== 0) {
            const root = this.body.rows.places.at(op.place).root;
            if (!is<Id<Slot>>(root)) {
                throw new Error("Constant destination");
            }
            const parts = this.facts.parts.add(new RemainingParts(root, new Whole(), reverseDeclaration));
            occupancy = this.facts.replacements.add(new Occupied(parts));
            const reason = new Raising(this.error);
            const path = this.depart(here.block, event.failed(), reason, here.waiting);
            const put = this.facts.actions.add(
                new Action(here.scope, work, path.first, impossible, new Run<FlagChange, VerifiedPool>(0, 0)),
            );
            const failed = new Route(path.reason, put, path.to);
            first = this.sequence(group, here.scope, new Tail(install, failed), event);
        } else {
            occupancy = this.facts.replacements.add(new FirstStore());
        }
        const path = new Route(new Normal(), first, new Completed(id));
        const start = this.register(new Replace(id), event, path, occupancy);
        this.sites.add(id.position, start);
    }

    private shorten(this: mut<Fixture>, here: Visit, id: OperationId, op: Call): void {
        const target = elementUse(op.target);
        if (target === null || !target.use.releases) {
            if (!is<MachineTarget>(op.target)) {
                return;
            }
            const action = op.target.operation;
            if (!is<Storage>(action) || !storageEnd.same(action.action)) {
                return;
            }
        }
        const source = this.body.taken(this.body.at(op.inputs, 0));
        if (!is<Id<Slot>>(source)) {
            throw new Error("No collection for the range");
        }
        const parts = this.facts.parts.add(new RemainingParts(source, new Range(id), descendingIndex));
        const event = new Event(id, "shorten", here.waiting);
        const reason = new Raising(this.error);
        const failed = this.depart(here.block, event.failed(), reason, here.waiting);
        const action = this.action(here.scope, new EndRemaining(parts), new Tail(null, failed), event);
        const path = new Route(new Normal(), action, new Completed(id));
        const start = this.register(new Shorten(id), event, path, null);
        this.sites.add(id.position, start);
    }

    private childBlock(this: mut<Fixture>, visit: Visit, id: OperationId, side: uint32, scope: ScopeId): Id<Block> {
        const block = this.child(id, side);
        appendRow(this.pending, new Visit(block, visit.waiting, scope));
        return block;
    }

    private operation(this: mut<Fixture>, visit: Visit, id: OperationId, next: OperationId | null): void {
        const op = this.body.rows.operations.at(id).operation;
        const waiting = visit.waiting;
        if (is<Leave>(op)) {
            const event = new Event(id, wayLeft.label, waiting);
            const reason = leaving(this.body, op, this.error);
            const path = this.depart(visit.block, event, reason, waiting);
            this.edge(id, wayLeft, waiting, path);
            return;
        }
        if (is<Write>(op)) {
            this.replacement(visit, id, op);
        }
        if (is<Call>(op)) {
            this.shorten(visit, id, op);
        }
        if (is<Scope>(op)) {
            this.childBlock(visit, id, 0, op.mark);
        } else if (is<Protect>(op)) {
            this.childBlock(visit, id, 0, visit.scope);
            if (op.handler !== null) {
                this.childBlock(visit, id, 1, visit.scope);
            }
        } else if (is<Choose | Loop>(op)) {
            const first = this.childBlock(visit, id, 0, visit.scope);
            const second = this.childBlock(visit, id, 1, visit.scope);
            if (is<Choose>(op)) {
                this.edge(id, wayYes, waiting, directed(new Normal(), new First(first)));
                this.edge(id, wayNo, waiting, directed(new Normal(), new First(second)));
            }
        } else {
            const issue = new Event(id, wayFailed.label, waiting);
            const reason = new Raising(this.error);
            const path = this.depart(visit.block, issue, reason, waiting);
            this.edge(id, wayFailed, waiting, path);
        }
        if (id.position < this.draft.completes.count() && this.draft.completes.at(id.position) === 0) {
            return;
        }
        const done = new Event(id, wayCompleted.label, waiting);
        const path =
            next === null
                ? this.depart(visit.block, done, new Normal(), waiting)
                : directed(new Normal(), new Next(next));
        this.edge(id, wayCompleted, waiting, path);
    }

    private block(this: mut<Fixture>, visit: Visit): void {
        const row: Block = this.facts.blocks.at(visit.block);
        if (row.count === 0) {
            const event = new Event(new Id<OperationRow>(0), "empty", visit.waiting);
            const path = this.depart(visit.block, event, new Normal(), visit.waiting);
            const start = this.register(new Empty(visit.block), event, path, null);
            this.boundaries.add(visit.scope.position, start);
        }
        for (let i: uint32 = 0; i < row.count; i += 1) {
            const id = this.body.rows.operation(row, i);
            const next = i + 1 === row.count ? null : this.body.rows.operation(row, i + 1);
            this.operation(visit, id, next);
        }
    }

    private flags(this: mut<Fixture>): void {
        for (let i: uint32 = 0; i < rowCount(this.draft.bits); i += 1) {
            const bit = rowAt(this.draft.bits, i);
            let changes = new IdList<FlagChange>();
            for (let j: uint32 = 0; j < bit.changes.count; j += 1) {
                const update = rowAt(this.draft.changes, bit.changes.first + j);
                const unless = update.unless === 0 ? null : new Id<Flag>(update.unless - 1);
                for (let k: uint32 = 0; k < rowCount(this.events); k += 1) {
                    const event = rowAt(this.events, k);
                    if (event.operation.position !== update.operation || event.kind !== update.event) {
                        continue;
                    }
                    const change = new FlagChange(new Id<Start>(k), unless, new Id<Flag>(i), update.value);
                    changes.append(this.facts.changes.add(change));
                }
            }
            const run = this.facts.pool.run(changes);
            this.facts.flags.add(new Flag(new Id<ScopeMark>(bit.scope), bit.start, run));
        }
    }

    build(this: mut<Fixture>): void {
        this.layout();
        const root = new Id<Block>(0);
        const beginning = new Event(new Id<OperationRow>(0), "enter", null);
        const entry = this.register(new EnterBody(), beginning, directed(new Normal(), new First(root)), null);
        this.boundaries.add(0, entry);
        appendRow(this.pending, new Visit(root, null, rootScope()));
        while (rowCount(this.pending) > 0) {
            const visit = popRow(this.pending);
            this.block(visit);
        }
        for (let i: uint32 = 0; i < this.body.rows.scopes.count(); i += 1) {
            const run = this.facts.pool.run(this.boundaries.at(i));
            this.facts.boundaries.append(run);
        }
        for (let i: uint32 = 0; i < this.body.operationCount(); i += 1) {
            const starts = this.facts.pool.run(this.sites.at(i));
            const completes = i >= this.draft.completes.count() || this.draft.completes.at(i) !== 0;
            this.facts.operations.append(
                new OperationFacts(
                    new Outcome(true, true, completes),
                    starts,
                    new Run<LivePlace, VerifiedPool>(0, 0),
                    new Run<Waiting, VerifiedPool>(0, 0),
                    new Run<Use, VerifiedPool>(0, 0),
                ),
            );
        }
        this.flags();
    }

    finish(this: owned<Fixture>): Facts {
        const empty = new Facts(writtenFailurePossible);
        const value = move(this.facts);
        this.facts = move(empty);
        return move(value);
    }
}

function paths(body: Body, draft: Draft, error: SlotId): Facts {
    let fixture = new Fixture(body, draft, error);
    fixture.build();
    return move(fixture).finish();
}

export function prescribed(body: owned<Body>, draft: Draft): Verified {
    const error = body.rows.slots.add(new Slot(localSlot, new Id<TypeRow>(0), ownedPassing, null, rootScope()));
    body.error = error;
    const rows = paths(body, draft, error);
    return new Verified(move(body), move(rows));
}
