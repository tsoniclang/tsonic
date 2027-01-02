import { joinedRelease, joinedFallible } from "../../../core/bodies/body.js";
import { endType } from "../../../core/bodies/accesses.js";
import { wholeSlot } from "../../../core/bodies/fillers.js";
import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { zeros, type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import {
    Action,
    type ActionId,
    Always,
    AfterLoop,
    Caller,
    CallerError,
    Closer,
    Context,
    Finalizer,
    Conditional,
    FirstStore,
    type Replacement,
    Flag,
    Replace,
    LoopStep,
    type Route,
    Handler,
    IfReady,
    Start,
    type StartId,
    ByFlag,
    EndRemaining,
    Range,
    Install,
    Lose,
    RemainingParts,
    type RemainingPartsId,
    RunEnd,
    Select,
    type Work,
    FlagChange,
    Possible,
} from "../../../core/bodies/release.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { Child } from "../../../core/bodies/links.js";
import { Protected, Store, StorePoints, Update } from "../../../core/bodies/statements.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import { FrameOccupied, FrameVacant, Guard, type FrameOccupancy } from "./events.js";
import {
    type BodyStamp,
    ExpressionRef,
    type Point,
    ProofOnly,
    samePoint,
    ScopeRef,
    StatementRef,
} from "../../../core/bodies/structure.js";
import { Call, releasedElement } from "../../../core/operations/call.js";
import { Borrow } from "../../../core/operations/transfer.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import { Edge, wayCompleted, wayFailed, wayLeft } from "../../../core/bodies/edge.js";
import { BreakExit, ContinueExit, Leave, Protect, ReturnExit, ThrowExit } from "../../../core/operations/control.js";
import {
    Breaking,
    ClosingBody,
    Continuing,
    Raising,
    type Reason,
    Returning,
    Value,
} from "../../../core/bodies/ways.js";
import { Cleanup } from "../../../core/storage/layout.js";
import { Place, type PlaceId } from "../../../core/storage/place.js";
import { type borrow, Error, invalidRange, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import { TypeRow, type TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";

export type Retained = TypeId | PlaceId | RemainingPartsId | ActionId;

function position(id: Retained): uint32 {
    if (is<Id<TypeRow>>(id)) {
        return id.position;
    }
    if (is<Id<Place>>(id)) {
        return id.position;
    }
    if (is<Id<RemainingParts>>(id)) {
        return id.position;
    }
    return id.position;
}

function domain(id: Retained): uint32 {
    if (is<Id<TypeRow>>(id)) {
        return 0;
    }
    if (is<Id<Place>>(id)) {
        return 1;
    }
    return is<Id<RemainingParts>>(id) ? 2 : 3;
}

export function rangeElement(program: Program, code: Verified, live: Range): TypeId {
    const op = code.body.row(live.bounds).operation;
    const element = is<Call>(op) ? releasedElement(program.types, op.target) : null;
    if (element === null) {
        throw new Error("Shortened collection has no element");
    }
    return element;
}

// The source slot identifies storage. A range ends only the removed elements.
function ended(program: Program, code: Verified, work: Work): TypeId | null {
    if (is<EndRemaining>(work)) {
        const live = code.remaining(work.parts).live;
        if (is<Range>(live)) {
            return rangeElement(program, code, live);
        }
    }
    return endType(code.body, code.facts, work);
}

class Storage {
    private keys: PairIndex;

    constructor(program: Program, code: Verified, kept: List<Retained>) {
        this.keys = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(kept); i += 1) {
            const id = rowAt(kept, i);
            const count = is<Id<TypeRow>>(id)
                ? program.types.count()
                : is<Id<Place>>(id)
                  ? code.body.placeCount()
                  : is<Id<RemainingParts>>(id)
                    ? code.remainingCount()
                    : code.actionCount();
            if (position(id) >= count) {
                invalidRange("Invalid retained id");
            }
            this.keys.insert(domain(id), position(id), 1);
        }
    }

    has(id: Retained): boolean {
        return this.keys.lookup(domain(id), position(id)) !== null;
    }

    retained(code: Verified, id: ActionId, work: Work): boolean {
        if (is<RunEnd>(work)) {
            const step = code.facts.releases.at(work.step);
            return this.has(id) || this.has(code.body.place(step.place).type) || this.has(step.place);
        }
        if (is<EndRemaining>(work)) {
            const parts = code.remaining(work.parts);
            return this.has(id) || this.has(work.parts) || this.has(code.body.slot(parts.source).type);
        }
        if (is<Lose>(work)) {
            const result = work.result;
            return is<Value>(result) && result.mode.owned() && (this.has(id) || this.has(result.type));
        }
        return false;
    }
}

function required(
    program: Program,
    code: Verified,
    work: Work,
    type: TypeId | null,
    scope: ActionScope | null,
): boolean {
    if (is<Install>(work)) {
        return true;
    }
    if (is<RunEnd>(work)) {
        const step = code.facts.releases.at(work.step);
        if (step.plain) {
            return false;
        }
        const supplier = code.end(step.place);
        if (supplier === null) {
            return true;
        }
        const closure = supplier.closure;
        if (closure === null) {
            return false;
        }
        if (scope === null || scope.selected.contents.hasExplicitHook(code.body.place(step.place).type)) {
            return true;
        }
        return scope.selected.ends.captures(program, closure);
    }
    return type !== null && (program.types.open(type) || is<Cleanup>(program.cleanup(type)));
}

export interface RangeEffects {
    rangeFails(id: OperationId): boolean;
}

export class ActionScope {
    readonly selected: borrow<Facts, selected>;
    readonly number: uint32;
    readonly ranges: borrow<RangeEffects | null, ranges>;
    constructor(selected: Facts, number: uint32, ranges: RangeEffects | null) {
        this.selected = selected;
        this.number = number;
        this.ranges = ranges;
    }
}

// One graph propagates demand for native work, the effects of each
// suffix and flag reads. A retained change in an otherwise empty arm
// can itself make its selecting bit necessary.
export class Actions {
    private needed: Uint32Vector;
    private failing: Uint32Vector;
    private requiredWork: Uint32Vector;
    private n: uint32;

    constructor(program: Program, code: Verified, kept: List<Retained>, scope: ActionScope | null) {
        const n = code.facts.actions.count();
        this.n = n;
        this.needed = zeros(n + n + code.facts.flags.count());
        this.failing = zeros(n);
        this.requiredWork = zeros(n);
        const storage = new Storage(program, code, kept);
        let graph = new Graph(this.needed.count());
        for (let i: uint32 = 0; i < n; i += 1) {
            const id = new Id<Action>(i);
            const action = code.facts.actions.at(id);
            const type = ended(program, code, action.work);
            const work = action.work;
            const place = is<RunEnd>(work) ? code.facts.releases.at(work.step).place : null;
            const slot = place === null ? null : wholeSlot(code.body, place);
            const joined: uint32 =
                slot !== null ? code.body.rows.joinedEnd(slot) : place === null ? 0 : code.body.rows.joinedPlace(place);
            const empty = scope !== null && slot !== null && scope.selected.ends.emptyLocal(scope.number, slot);
            const omitted =
                empty ||
                (scope !== null &&
                    type !== null &&
                    scope.selected.contents.visible(type) &&
                    !scope.selected.ends.visible(type));
            const total =
                scope !== null &&
                type !== null &&
                scope.selected.contents.throws(type) &&
                !scope.selected.failures.release(type);
            const live = is<EndRemaining>(work) ? code.remaining(work.parts).live : null;
            const possible = is<Possible>(action.failure);
            let fails = possible && (joined === joinedFallible || (!empty && !total));
            if (is<Range>(live)) {
                if (scope !== null && scope.ranges !== null) {
                    fails = scope.ranges.rangeFails(live.bounds);
                    if (fails && !possible) {
                        throw new Error("A selected range failure has no verified failure route");
                    }
                } else if (code.body.rows.joinedRange(live.bounds)) {
                    fails = possible;
                }
            }
            if (fails) {
                this.failing.replace(i, 1);
            }
            if (
                this.fails(id) ||
                joined >= joinedRelease ||
                (!omitted && required(program, code, action.work, type, scope))
            ) {
                this.requiredWork.replace(i, 1);
            }
            if (this.semantic(id) || storage.retained(code, id, action.work)) {
                this.needed.replace(i, 1);
            }
            this.connect(graph, code, id);
        }
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const prior = code.facts.replaced.at(new Id<Start>(i));
            if (prior !== null) {
                const occupancy = code.replacement(prior);
                if (is<Conditional>(occupancy)) {
                    this.needed.replace(n + n + occupancy.flag.position, 1);
                }
            }
        }
        // A frame may need the guard even when the type has no planned end.
        if (scope !== null && scope.selected.explicitFrames) {
            const writes: borrow<PairIndex> = code.facts.frameWrites;
            for (let i: uint32 = 0; i < writes.count(); i += 1) {
                const prior = code.replacement(new Id<Replacement>(writes.valueAt(i)));
                if (is<Conditional>(prior)) {
                    this.needed.replace(n + n + prior.flag.position, 1);
                }
            }
        }
        for (let i: uint32 = 0; i < code.facts.changes.count(); i += 1) {
            const id = new Id<FlagChange>(i);
            if (!code.observed(id)) {
                continue;
            }
            const change = code.change(id);
            const guard = change.unless;
            const at = change.at;
            const from = n + n + change.flag.position;
            if (guard !== null) {
                graph.connect(from, n + n + guard.position);
            }
            if (is<Id<Action>>(at)) {
                graph.connect(from, n + at.position);
            }
        }
        graph.spread(this.needed);
    }

    private connect(graph: mut<Graph>, code: Verified, id: ActionId): void {
        const action = code.facts.actions.at(id);
        const work = action.work;
        const at = id.position;
        const n = this.n;
        graph.connect(at, n + at);
        const next = action.then;
        if (next !== null) {
            graph.connect(n + next.position, n + at);
        }
        if (is<RunEnd>(work)) {
            const when = code.facts.releases.at(work.step).when;
            if (is<ByFlag>(when)) {
                graph.connect(at, n + n + when.flag.position);
            }
        } else if (is<Select>(work)) {
            const yes = work.yes;
            const no = work.no;
            if (yes !== null) {
                graph.connect(n + yes.position, at);
            }
            if (no !== null) {
                graph.connect(n + no.position, at);
            }
            graph.connect(at, n + n + work.flag.position);
        }
    }

    private index(id: ActionId): uint32 {
        if (id.position >= this.n) {
            invalidRange("Action outside the projected body");
        }
        return id.position;
    }

    semantic(id: ActionId): boolean {
        return this.requiredWork.at(this.index(id)) !== 0;
    }
    work(id: ActionId): boolean {
        return this.needed.at(this.index(id)) !== 0;
    }
    fails(id: ActionId): boolean {
        return this.failing.at(id.position) !== 0;
    }
    suffix(id: ActionId): boolean {
        return this.needed.at(this.n + this.index(id)) !== 0;
    }
    reads(flag: uint32): boolean {
        return this.needed.at(this.n + this.n + flag) !== 0;
    }
}

// Specialization can turn a conversion on the same statement into a write.
export function lexical(code: Verified, owner: BodyStamp, id: ScopeId): ScopeRef {
    const tree = code.body.structure();
    if (id.position < rowCount(tree.scopes) && rowAt(tree.scopes, id.position).proof.same(id)) {
        return new ScopeRef(owner, id.position);
    }
    for (let i: uint32 = 0; i < rowCount(tree.scopes); i += 1) {
        if (rowAt(tree.scopes, i).proof.same(id)) {
            return new ScopeRef(owner, i);
        }
    }
    throw new Error("No selected scope for an exit");
}

export function bit(code: Verified, owner: BodyStamp, id: Id<Flag>): Guard {
    return new Guard(lexical(code, owner, code.flag(id).scope), id.position);
}

// Read the prior state of the destination write. Preparation can also
// contain writes, so use the installation link in both phases.
export function frameOccupancy(code: Verified, owner: BodyStamp, points: PointUses, at: Point): FrameOccupancy | null {
    const node = at.node;
    if (!is<StatementRef>(node)) {
        return null;
    }
    const row = rowAt(code.body.structure().statements, node.position);
    const pair = is<Store<Child>>(row.kind)
        ? new StorePoints(row.kind.replace, row.kind.install)
        : is<Update<Child>>(row.kind)
          ? new StorePoints(row.kind.replace, row.kind.install)
          : null;
    if (pair === null || (!samePoint(pair.install, at) && !samePoint(pair.replace, at))) {
        return null;
    }
    const point = pair.install;
    for (let i: uint32 = 0; i < points.count(point); i += 1) {
        const op = points.operation(point, i);
        const stored = code.facts.frameWrites.lookup(op.position, 0);
        if (stored !== null) {
            const prior = code.replacement(new Id<Replacement>(stored));
            if (is<Conditional>(prior)) {
                return bit(code, owner, prior.flag);
            }
            return is<FirstStore>(prior) ? new FrameVacant() : new FrameOccupied();
        }
    }
    return null;
}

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

export function arrives(start: Start, at: Context): boolean {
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

// Most points have no changes. They share the empty run at index zero.
class Groups<T> {
    private index: Uint32Vector;
    private rows: List<IdList<T>>;

    constructor(count: uint32) {
        this.index = zeros(count);
        this.rows = createList<IdList<T>>();
        appendRow(this.rows, new IdList<T>());
    }

    add(this: mut<Groups<T>>, at: uint32, id: Id<T>): void {
        let position = this.index.at(at);
        if (position === 0) {
            position = rowCount(this.rows);
            this.index.replace(at, position);
            appendRow(this.rows, new IdList<T>());
        }
        editRow(this.rows, position).append(id);
    }

    at(position: uint32): borrow<IdList<T>, this> {
        return rowAt(this.rows, this.index.at(position));
    }
}

// A loop can revisit a staging slot without displacing any work.
// Retain changes on reuse and every explicit replacement point.
function initializations(code: Verified, completions: mut<Uint32Vector>): Uint32Vector {
    let direct = zeros(code.startCount());
    const tree = code.body.structure();
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const start = code.start(id);
        const at = start.site;
        const answer = code.answer(id);
        if (!is<Replace>(at) || !is<Possible>(answer)) {
            continue;
        }
        if (replacementAt(code, tree.link(at.write).point) !== null) {
            continue;
        }
        const first = code.route(answer.route).first;
        if (first === null || code.exits(id).count !== 0) {
            continue;
        }
        const action = code.action(first);
        const work = action.work;
        if (!is<Install>(work) || !work.write.same(at.write) || action.then !== null || is<Possible>(action.failure)) {
            continue;
        }
        if (!is<FirstStore>(code.replaced(id)) && action.changes.count !== 0) {
            continue;
        }
        const owner = completed(code, at.write, new Context(start.waiting, start.closing));
        if (owner !== null && is<Possible>(code.answer(owner))) {
            direct.replace(i, owner.position + 1);
            completions.replace(first.position, owner.position + 1);
        }
    }
    return move(direct);
}

export class Initializations {
    private readonly direct: Uint32Vector;
    private readonly completions: Uint32Vector;

    constructor(code: Verified) {
        let completions = zeros(code.actionCount());
        this.direct = initializations(code, completions);
        this.completions = move(completions);
    }

    owner(at: StartId | ActionId): StartId | null {
        const to = is<Id<Start>>(at) ? this.direct.at(at.position) : this.completions.at(at.position);
        return to === 0 ? null : new Id<Start>(to - 1);
    }
}

// Arrival order tests presence. Change arrival bits before updating presence,
// including the clear before a failing end.
export class Flags {
    private scopes: Groups<Flag>;
    private starts: Groups<FlagChange>;
    private steps: Groups<FlagChange>;

    constructor(code: Verified, actions: Actions, initial: Initializations) {
        this.scopes = new Groups<Flag>(code.body.scopeCount());
        this.starts = new Groups<FlagChange>(code.facts.starts.count());
        this.steps = new Groups<FlagChange>(code.facts.actions.count());
        for (let i: uint32 = 0; i < code.facts.flags.count(); i += 1) {
            if (!actions.reads(i)) {
                continue;
            }
            const id = new Id<Flag>(i);
            this.scopes.add(code.flag(id).scope.position, id);
        }
        this.collect(code, actions, initial, true);
        this.collect(code, actions, initial, false);
    }

    private collect(
        this: mut<Flags>,
        code: Verified,
        actions: Actions,
        initial: Initializations,
        guarded: boolean,
    ): void {
        for (let i: uint32 = 0; i < code.facts.changes.count(); i += 1) {
            const id = new Id<FlagChange>(i);
            const change = code.change(id);
            const at = change.at;
            if (!is<Id<Start>>(at) || !code.observed(id) || !actions.reads(change.flag.position)) {
                continue;
            }
            if ((change.unless !== null) === guarded) {
                const to = initial.owner(at);
                this.starts.add(to === null ? at.position : to.position, id);
            }
        }
        for (let i: uint32 = 0; i < code.facts.actions.count(); i += 1) {
            const run = code.action(new Id<Action>(i)).changes;
            for (let j: uint32 = 0; j < run.count; j += 1) {
                const id = code.at(run, j);
                const change = code.change(id);
                if (!code.observed(id) || !actions.reads(change.flag.position)) {
                    continue;
                }
                if ((change.unless !== null) === guarded) {
                    const to = initial.owner(new Id<Action>(i));
                    if (to === null) {
                        this.steps.add(i, id);
                    } else {
                        this.starts.add(to.position, id);
                    }
                }
            }
        }
    }

    flags(scope: ScopeId): borrow<IdList<Flag>, this> {
        return this.scopes.at(scope.position);
    }

    changes(at: StartId | ActionId): borrow<IdList<FlagChange>, this> {
        if (is<Id<Action>>(at)) {
            return this.steps.at(at.position);
        }
        return this.starts.at(at.position);
    }
}

// Compare a pair only once, even when the same suffix is reached both
// by completing an end and by replacing the error on failure.
function pair(pairs: mut<PairIndex>, left: ActionId | null, right: ActionId | null): boolean {
    if (left === null || right === null) {
        return left === null && right === null;
    }
    if (!left.same(right)) {
        pairs.insert(left.position, right.position, 1);
    }
    return true;
}

function samePresence(code: Verified, a: StartId, b: StartId): boolean {
    const x = code.facts.replaced.at(a);
    const y = code.facts.replaced.at(b);
    if (x === null || y === null) {
        return x === null && y === null;
    }
    const left = code.replacement(x);
    const right = code.replacement(y);
    if (is<Conditional>(left)) {
        return is<Conditional>(right) && left.flag.same(right.flag);
    }
    return !is<Conditional>(right) && is<FirstStore>(left) === is<FirstStore>(right);
}

function boundaries(code: Verified, pairs: mut<PairIndex>, a: StartId, b: StartId): boolean {
    if (!samePresence(code, a, b)) {
        return false;
    }
    const left = code.exits(a);
    const right = code.exits(b);
    if (left.count !== right.count) {
        return false;
    }
    for (let i: uint32 = 0; i < left.count; i += 1) {
        const x = code.exit(code.at(left, i));
        const y = code.exit(code.at(right, i));
        if (!x.scope.same(y.scope) || !pair(pairs, x.first, y.first) || !pair(pairs, x.after, y.after)) {
            return false;
        }
    }
    const u = code.answer(a);
    const v = code.answer(b);
    if (!is<Possible>(u) || !is<Possible>(v)) {
        return false;
    }
    return pair(pairs, code.route(u.route).first, code.route(v.route).first);
}

function sameChanges(code: Verified, flags: Flags, first: StartId | ActionId, second: StartId | ActionId): boolean {
    const left = flags.changes(first);
    const right = flags.changes(second);
    if (left.count() !== right.count()) {
        return false;
    }
    for (let i: uint32 = 0; i < left.count(); i += 1) {
        const x = code.change(left.at(i));
        const y = code.change(right.at(i));
        const a = x.unless;
        const b = y.unless;
        if (!x.flag.same(y.flag) || x.value !== y.value || (a === null ? b !== null : b === null || !a.same(b))) {
            return false;
        }
    }
    return true;
}

function sameDuty(code: Verified, pairs: mut<PairIndex>, a: Work, b: Work): boolean {
    if (is<Select>(a)) {
        return is<Select>(b) && a.flag.same(b.flag) && pair(pairs, a.yes, b.yes) && pair(pairs, a.no, b.no);
    }
    if (is<Install>(a)) {
        // Installations checks both arms against this unique write.
        return is<Install>(b) && a.write.same(b.write);
    }
    if (!is<RunEnd>(a) || !is<RunEnd>(b)) {
        return false;
    }
    const x = code.release(a.step);
    const y = code.release(b.step);
    if (!x.place.same(y.place) || x.plain !== y.plain) {
        return false;
    }
    const left = x.when;
    const right = y.when;
    if (is<ByFlag>(left)) {
        return is<ByFlag>(right) && left.flag.same(right.flag);
    }
    return is<Always>(left) ? is<Always>(right) : is<IfReady>(right);
}

function sameFailure(code: Verified, a: Possible, b: Possible): boolean {
    const x = code.arrival(a.route);
    const y = code.arrival(b.route);
    if (x.waiting !== null || y.waiting !== null || x.closing !== null || y.closing !== null) {
        return false;
    }
    const left = code.route(a.route);
    const right = code.route(b.route);
    const reason = left.reason;
    const other = right.reason;
    if (!is<Raising>(reason) || !is<Raising>(other) || !reason.error.same(other.error)) {
        return false;
    }
    const u = left.to;
    const v = right.to;
    if (is<CallerError>(u)) {
        return is<CallerError>(v) && u.error.same(v.error);
    }
    return is<Handler>(u) && is<Handler>(v) && u.protect.same(v.protect) && u.error.same(v.error);
}

export function sameExit(code: Verified, failed: Uint32Vector, flags: Flags, left: StartId, right: StartId): boolean {
    let pairs = new PairIndex();
    if (!sameChanges(code, flags, left, right) || !boundaries(code, pairs, left, right)) {
        return false;
    }
    for (let i: uint32 = 0; i < pairs.count(); i += 1) {
        const a = new Id<Action>(pairs.leftAt(i));
        const b = new Id<Action>(pairs.rightAt(i));
        const x = code.action(a);
        const y = code.action(b);
        if (
            !x.scope.same(y.scope) ||
            !sameDuty(code, pairs, x.work, y.work) ||
            !sameChanges(code, flags, a, b) ||
            !pair(pairs, x.then, y.then)
        ) {
            return false;
        }
        const u = x.failure;
        const v = y.failure;
        if (is<Possible>(u)) {
            const p = failed.at(a.position);
            const q = failed.at(b.position);
            if (
                !is<Possible>(v) ||
                !sameFailure(code, u, v) ||
                p === 0 ||
                q === 0 ||
                !sameChanges(code, flags, new Id<Start>(p - 1), new Id<Start>(q - 1)) ||
                !boundaries(code, pairs, new Id<Start>(p - 1), new Id<Start>(q - 1))
            ) {
                return false;
            }
        } else if (is<Possible>(v)) {
            return false;
        }
    }
    return true;
}

function samePayload(x: Reason, y: Reason): boolean {
    if (is<Breaking>(x)) {
        return is<Breaking>(y) && x.loop.same(y.loop);
    }
    if (is<Continuing>(x)) {
        return is<Continuing>(y) && x.loop.same(y.loop);
    }
    if (is<Returning>(x)) {
        if (!is<Returning>(y)) {
            return false;
        }
        const left = x.result;
        const right = y.result;
        if (is<Value>(left)) {
            return (
                is<Value>(right) &&
                left.slot.same(right.slot) &&
                left.type.same(right.type) &&
                left.mode.same(right.mode)
            );
        }
        return !is<Value>(right);
    }
    const left = is<Raising>(x) ? x.error : is<ClosingBody>(x) ? x.error : null;
    const right = is<Raising>(y) ? y.error : is<ClosingBody>(y) ? y.error : null;
    return left !== null && right !== null && left.same(right);
}

function terminal(code: Verified, edge: Edge, route: Route): boolean {
    const op = code.body.row(edge.operation).operation;
    const reason = route.reason;
    const to = route.to;
    if (is<Leave>(op) && edge.way.same(wayLeft)) {
        const exit = op.exit;
        if (is<ReturnExit>(exit)) {
            return is<Returning>(reason) && is<Caller>(to);
        }
        if (is<BreakExit>(exit)) {
            return (
                is<Breaking>(reason) && exit.loop.same(reason.loop) && is<AfterLoop>(to) && to.loop.same(reason.loop)
            );
        }
        if (is<ContinueExit>(exit)) {
            return (
                is<Continuing>(reason) && exit.loop.same(reason.loop) && is<LoopStep>(to) && to.loop.same(reason.loop)
            );
        }
        if (!is<ThrowExit>(exit)) {
            return false;
        }
    } else if (!edge.way.same(wayFailed) || !code.fails(edge.operation)) {
        return false;
    }
    if (is<Raising>(reason)) {
        return is<CallerError>(to) || is<Handler>(to);
    }
    return is<ClosingBody>(reason) && reason.error !== null && is<Closer>(to) && to.error !== null;
}

export function sameEscape(code: Verified, left: StartId, right: StartId): boolean {
    const x = code.start(left);
    const y = code.start(right);
    const edge = x.site;
    const other = y.site;
    const a = code.answer(left);
    const b = code.answer(right);
    if (
        !is<Edge>(edge) ||
        !is<Edge>(other) ||
        !edge.same(other) ||
        x.waiting === null ||
        y.waiting === null ||
        !is<Possible>(a) ||
        !is<Possible>(b)
    ) {
        return false;
    }
    let first = a.route;
    let second = b.route;
    for (let i: uint32 = 0; i <= code.waitingCount(); i += 1) {
        const u = code.route(first);
        const v = code.route(second);
        if (!samePayload(u.reason, v.reason)) {
            return false;
        }
        const p = u.to;
        const q = v.to;
        const next = code.arrival(first);
        const following = code.arrival(second);
        if (is<Finalizer>(p) && is<Finalizer>(q)) {
            const one = code.waiting(p.waiting);
            const two = code.waiting(q.waiting);
            if (
                one.parent !== null ||
                two.parent !== null ||
                !one.protect.same(two.protect) ||
                !samePayload(one.reason, two.reason) ||
                !samePayload(u.reason, one.reason)
            ) {
                return false;
            }
            first = one.resume;
            second = two.resume;
            const f = code.route(first).first;
            const g = code.route(second).first;
            if (f === null ? g !== null : g === null || !f.same(g)) {
                return false;
            }
            continue;
        }
        if (
            next.waiting !== null ||
            following.waiting !== null ||
            next.closing !== null ||
            following.closing !== null ||
            !terminal(code, edge, u) ||
            !terminal(code, edge, v)
        ) {
            return false;
        }
        if (is<Handler>(p)) {
            return is<Handler>(q) && p.protect.same(q.protect) && p.error.same(q.error);
        }
        return !is<Handler>(q);
    }
    return false;
}

export function proofOnly(code: Verified, point: Point): boolean {
    const tree = code.body.structure();
    const node = point.node;
    if (is<ExpressionRef>(node)) {
        return is<ProofOnly>(rowAt(rowAt(tree.expressions, node.position).site.phases, point.phase));
    }
    return is<ProofOnly>(rowAt(rowAt(tree.statements, node.position).site.phases, point.phase));
}

// Lowering borrows the destination to protect it for the duration of
// the update. Observing the old value is the first executable use of
// that right. Do not move cuts belonging to any of the other operands.
export function separationPoint(code: Verified, id: OperationId): Point {
    const tree = code.body.structure();
    const linked = tree.link(id).point;
    const node = linked.node;
    if (is<StatementRef>(node) && proofOnly(code, linked)) {
        const op = code.body.row(id).operation;
        const row = rowAt(tree.statements, node.position);
        const destination = row.destination;
        if (is<Borrow>(op) && op.access.mutable() && destination !== null && destination.same(op.place)) {
            if (is<Update<Child>>(row.kind)) {
                return row.kind.old;
            }
            if (is<Store<Child>>(row.kind) && row.kind.previous !== null) {
                return row.kind.previous.old;
            }
        }
    }
    return linked;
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
