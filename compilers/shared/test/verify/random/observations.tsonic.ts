import { proofRows, proofOperation, proofBody } from "../../lowering/proof.tsonic.js";
import { Observations } from "../../../src/flow/facts.js";
import { is, move, type mut, type uint32 } from "../../../src/platform/core.js";
export function observations(): Observations {
    return new Observations();
}
export function enter(o: mut<Observations>, point: uint32): boolean {
    return o.enter(point);
}
export function observe(o: mut<Observations>, point: uint32, fact: uint32): boolean {
    return o.observe(point, fact);
}
export function together(o: mut<Observations>, point: uint32, left: uint32, right: uint32): boolean {
    return o.together(point, left, right);
}
export function reached(o: Observations, point: uint32): boolean {
    return o.reached(point);
}
export function observed(o: Observations, point: uint32, fact: uint32): boolean {
    return o.observed(point, fact);
}
export function paired(o: Observations, point: uint32, left: uint32, right: uint32): boolean {
    return o.paired(point, left, right);
}
export function singles(o: Observations, point: uint32): uint32 {
    return o.singleCount(point);
}
export function single(o: Observations, point: uint32, index: uint32): uint32 {
    return o.singleAt(point, index);
}
export function pairs(o: Observations, point: uint32): uint32 {
    return o.pairCount(point);
}
export function left(o: Observations, point: uint32, index: uint32): uint32 {
    return o.leftAt(point, index);
}
export function right(o: Observations, point: uint32, index: uint32): uint32 {
    return o.rightAt(point, index);
}

import { Regions } from "../../../src/flow/regions.js";
import { Facts } from "../../../src/flow/facts.js";
import { Id } from "../../../src/base/identity/id.js";
import { type Merge, Paths } from "../../../src/flow/paths.js";
import { changes, seed } from "../../../src/flow/seeds.js";
export function affected(write: uint32, read: uint32, contents: boolean): boolean {
    let r = new Regions();
    const root = r.root(0);
    const shared = r.shared(root, 11);
    r.cover(shared, 0, 0);
    r.cover(shared, 1, 2);
    const first = r.part(root, 0, 0);
    const second = r.part(root, 0, 1);
    const element = r.element(second, 0);
    const any = r.element(second, null);
    const tag = r.field(first, 0);
    const value = r.field(shared, 0);
    const a =
        write === 0
            ? root
            : write === 1
              ? shared
              : write === 2
                ? first
                : write === 3
                  ? second
                  : write === 4
                    ? element
                    : any;
    const b =
        read === 0
            ? root
            : read === 1
              ? shared
              : read === 2
                ? first
                : read === 3
                  ? second
                  : read === 4
                    ? element
                    : read === 5
                      ? any
                      : read === 6
                        ? tag
                        : value;
    const found = r.changed(a, contents);
    for (let i: uint32 = 0; i < found.places.count(); i += 1) {
        if (found.places.at(i).same(b)) {
            return true;
        }
    }
    return false;
}

class TestPlace {}
class Held {}
class Every implements Merge<TestPlace, Held> {
    merge(this: mut<Every>, _key: Id<TestPlace>, left: Id<Held> | null, right: Id<Held> | null): Id<Held> | null {
        return left !== null && right !== null ? left : null;
    }
}

// At its first entry the loop takes x if y is occupied. A second arrival with
// y vacant cannot reuse that kill even when x itself has not changed.
export function seeded(keep: boolean): boolean {
    let facts = new Facts<TestPlace, Held>();
    let rule = new Every();
    const x = new Id<TestPlace>(0);
    const y = new Id<TestPlace>(1);
    facts.set(x, new Id<Held>(0));
    facts.set(y, new Id<Held>(1));
    let head = new Paths<TestPlace, Held>(facts.mark());
    head.collect(facts, rule);
    facts.set(x, null);
    head.collect(facts, rule);
    facts.undo(head.mark);
    const learned = changes(head, facts);
    facts.set(y, null);
    if (keep) {
        facts.set(y, new Id<Held>(1));
    }
    seed(learned, facts, rule);
    return facts.get(x) === null;
}

import { noMembers } from "../../../src/base/identity/sets.js";
import { OperationRow } from "../../../src/core/operations/operation.js";
import type { Region } from "../../../src/flow/regions.js";
import { Access, by, Entry, granted } from "../../../src/verify/state/entries.js";
import { noSupport, Supports } from "../../../src/verify/state/supports.js";
import { Points } from "../../../src/verify/state/recording.js";
import {
    empty,
    full,
    idle,
    includes,
    joined,
    loose,
    type StateId,
    unfinished,
    whole,
} from "../../../src/verify/state/state.js";

function alternative(i: uint32): StateId {
    if (i === 0) {
        return empty();
    }
    if (i === 1) {
        return idle();
    }
    if (i === 2) {
        return loose();
    }
    return i === 3 ? full() : unfinished();
}

function visits(a: uint32, b: uint32, c: uint32): StateId {
    return joined(joined(alternative(a), alternative(b)), alternative(c));
}
export function may(a: uint32, b: uint32, c: uint32, k: uint32): boolean {
    return includes(visits(a, b, c), alternative(k));
}
export function mustRead(a: uint32, b: uint32, c: uint32): boolean {
    return whole(visits(a, b, c));
}
export function grants(reverse: boolean): boolean {
    let supports = new Supports();
    const source = new Id<Region>(0);
    const way = by(noMembers<Region>());
    const access = new Access(true, false, false);
    const first = new Entry(source, access, way, granted(new Id<OperationRow>(0)));
    const second = new Entry(source, access, way, granted(new Id<OperationRow>(1)));
    const a = supports.withEntry(noSupport(), reverse ? second : first);
    const b = supports.withEntry(noSupport(), reverse ? first : second);
    const both = supports.union(a, b);
    if (supports.entryCount(both) !== 2 || !both.same(supports.union(b, a))) {
        return false;
    }
    const one = supports.brokenAt(both, reverse ? 1 : 0, new Id<OperationRow>(2));
    const found = supports.entryAt(one, 0);
    const next = supports.entryAt(one, 1);
    const broken = found.status.cut === null ? next : found;
    const other = found.status.cut === null ? found : next;
    const grant = broken.status.grant;
    const remaining = other.status.grant;
    if (grant === null || remaining === null || grant.position !== 0 || remaining.position !== 1) {
        return false;
    }
    if (broken.status.cut === null || other.status.cut !== null) {
        return false;
    }
    const restored = supports.whole(one);
    const cases = supports.union(one, both);
    return restored.same(both) && supports.entryCount(cases) === 3;
}
export function pointHistory(): boolean {
    let points = new Points(true);
    const from = points.point(0, 0, 0);
    const to = points.point(0, 1, 0);
    const nested = points.point(0, 1, 1);
    if (to === from || nested === to) {
        return false;
    }
    const a = points.edge(from, to, 0, 0);
    const b = points.edge(from, to, 0, 1);
    const c = points.edge(from, to, 0, null);
    if (points.edge(from, to, 0, 0) !== a || points.incoming(to) !== 3 || points.incoming(nested) !== 0) {
        return false;
    }
    const first = points.mate(a);
    const second = points.mate(b);
    if (points.mate(c) !== null || first === null || second === null || first !== 0 || second !== 1) {
        return false;
    }
    return points.predecessor(to, 0) === a && points.predecessor(to, 1) === b && points.predecessor(to, 2) === c;
}

import { type ComparisonAnswers, verifyComparisons } from "../../../src/verify/state/evidence.js";
import { CaptureSlot, InputSlot, localSlot, Slot, type SlotRole } from "../../../src/core/storage/slot.js";

class Checked implements ComparisonAnswers {
    readonly caller: boolean;
    readonly settled: boolean;
    readonly completeSet: boolean;

    constructor(caller: boolean, settled: boolean, completeSet: boolean) {
        this.caller = caller;
        this.settled = settled;
        this.completeSet = completeSet;
    }

    count(): uint32 {
        return 1;
    }
    pointAt(_index: uint32): uint32 {
        return 1;
    }
    accounts(_index: uint32, edge: uint32): boolean {
        return edge === 0 || this.caller;
    }
    settledAt(_index: uint32): boolean {
        return this.settled;
    }
    complete(): boolean {
        return this.completeSet;
    }
}
export function evidenced(caller: boolean, settled: boolean, completeSet: boolean): boolean {
    let points = new Points(true);
    const from = points.point(0, 0, 0);
    const to = points.point(1, 0, 0);
    points.edge(from, to, 0, 0);
    points.edge(from, to, 0, 1);
    verifyComparisons(points, new Checked(caller, settled, completeSet));
    return true;
}

import { Fillers } from "../../../src/core/bodies/fillers.js";
import { Copy, Write } from "../../../src/core/operations/transfer.js";
import type { Constant } from "../../../src/core/storage/constant.js";
import type { InstanceKey } from "../../../src/core/storage/key.js";
import { rootScope } from "../../../src/core/storage/marks.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { Place, type Step } from "../../../src/core/storage/place.js";
import { Run, type BodyPool } from "../../../src/core/storage/run.js";
import { Counter } from "../../../src/diagnostics/counter.js";
import { budgetWork } from "../../../src/diagnostics/dimensions.js";
import { Reports } from "../../../src/diagnostics/reports.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../../src/source/limits.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { ownedPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";
import {
    type Bodies,
    type Effect,
    type EffectId,
    Effects,
    Escaped,
    solve,
    Summaries,
} from "../../../src/verify/effects/effects.js";
import { Suppliers } from "../../../src/verify/effects/suppliers.js";
import { lenient, possible, settled } from "../../../src/verify/state/state.js";

export function arrivalIsSeparate(): boolean {
    return !lenient(possible()) && !settled(possible());
}

// A and B call one another. B runs the end of C inside a protected
// region. Only when C fails does B reach its handler, which throws.
class Recursion implements Bodies {
    readonly early: boolean;
    readonly fails: boolean;

    constructor(early: boolean, fails: boolean) {
        this.early = early;
        this.fails = fails;
    }

    walk(effects: Effects, body: EffectId, _reports: mut<Reports>): Escaped | null {
        const end: uint32 = this.early ? 0 : 2;
        if (body.position === end) {
            return new Escaped(false, this.fails);
        }
        if (body.position !== 1) {
            return effects.of(new Id<Effect>(1));
        }
        if (effects.fails(new Id<InstanceKey>(end))) {
            return new Escaped(true, true);
        }
        return effects.of(new Id<Effect>(2 - end));
    }
}

export function effectsThroughCleanup(early: boolean, fails: boolean): boolean {
    let summaries = new Summaries(3);
    for (let i: uint32 = 0; i < 3; i += 1) {
        summaries.effects.declare(true, false);
    }
    const a = new Id<InstanceKey>(early ? 2 : 0);
    const b = new Id<InstanceKey>(1);
    const end = new Id<InstanceKey>(early ? 0 : 2);
    summaries.relies(a, b);
    summaries.relies(b, a);
    summaries.relies(b, end);
    summaries.relies(b, end);
    const limits = new ProjectLimits(
        new SourceLimits(1, 1000, 1000, 100),
        new AnalysisLimits(128, 10000, 100),
        new EvaluationLimits(100, 100, 1000),
    );
    let reports = new Reports(limits, new Counter(budgetWork, 10000));
    const effects = solve<Recursion>(move(summaries), new Recursion(early, fails), reports);
    if (effects === null || reports.stopped()) {
        return false;
    }
    return (
        effects.written(a) === fails &&
        effects.written(b) === fails &&
        effects.fails(end) === fails &&
        !effects.written(end)
    );
}

export function delayedEffects(execute: boolean, close: boolean): boolean {
    let effects = new Effects(1);
    effects.declare(false, true);
    const body = new Id<InstanceKey>(0);
    const id = effects.row(body);
    let first = new Escaped(execute, execute);
    effects.fail(id, first);
    let second = new Escaped(false, false);
    if (close) {
        second.onClose();
    }
    effects.fail(id, second);
    return (
        effects.completes(body) &&
        !effects.fails(body) &&
        effects.executionMayFail(body) === execute &&
        effects.closeMayFail(body) === close
    );
}

export function uniqueFunction(kind: uint32): boolean {
    let rows = proofRows();
    const type = new Id<TypeRow>(0);
    const role: SlotRole = kind === 0 ? localSlot : kind === 1 ? new InputSlot(0) : new CaptureSlot(0);
    const slot = rows.slots.add(new Slot(role, type, ownedPassing, null, rootScope()));
    const place = rows.places.add(new Place(slot, new Run<Step, BodyPool>(0, 0), type));
    const write = new Write(place, new Id<Constant>(0), null);
    proofOperation(rows, new OperationRow(new Origin(new Id<Node>(0), roleWritten), write));
    const fillers = new Fillers(rows);
    const suppliers = new Suppliers(rows, fillers);
    return suppliers.of(slot) !== null;
}

export function circularFunction(): boolean {
    let rows = proofRows();
    const type = new Id<TypeRow>(0);
    const a = rows.slots.add(new Slot(localSlot, type, ownedPassing, null, rootScope()));
    const b = rows.slots.add(new Slot(localSlot, type, ownedPassing, null, rootScope()));
    const one = rows.places.add(new Place(a, new Run<Step, BodyPool>(0, 0), type));
    const two = rows.places.add(new Place(b, new Run<Step, BodyPool>(0, 0), type));
    const origin = new Origin(new Id<Node>(0), roleWritten);
    proofOperation(rows, new OperationRow(origin, new Copy(a, two)));
    proofOperation(rows, new OperationRow(origin, new Copy(b, one)));
    const fillers = new Fillers(rows);
    const suppliers = new Suppliers(rows, fillers);
    return suppliers.of(a) === null && suppliers.of(b) === null;
}

import { IdList } from "../../../src/base/identity/list.js";
import { Body } from "../../../src/core/bodies/body.js";
import { Breaking, ClosingBody, Continuing, Returning, Void } from "../../../src/core/bodies/ways.js";
import { after, enterStep } from "../../../src/core/bodies/walk.js";
import { BreakExit, ContinueExit, type Exit, Loop } from "../../../src/core/operations/control.js";
import { Block } from "../../../src/core/storage/block.js";
import type { LoopMark } from "../../../src/core/storage/marks.js";
import { Continuations, waitingReason } from "../../../src/verify/checks/continuations.js";
import { afterOperation, emptyBlock } from "../../../src/verify/state/recording.js";

function looping(): Body {
    let rows = proofRows();
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const empty = new Block(0, 0);
    const loop = new Loop(new Id<LoopMark>(0), empty, empty);
    const id = proofOperation(rows, new OperationRow(origin, loop));
    let ids = new IdList<OperationRow>();
    ids.append(id);
    const root = rows.block(ids);
    return proofBody(move(rows), new Run<Slot, BodyPool>(0, 0), new Run<Slot, BodyPool>(0, 0), null, root);
}

export function emptyRoutes(jumping: boolean): boolean {
    const body = looping();
    let graph = new Continuations(body, true);
    const loop = new Id<OperationRow>(0);
    const first = graph.child(loop, 0, 0);
    const step = graph.child(loop, 1, 0);
    if (first === step || graph.points.site(first) !== 1 || graph.points.site(step) !== 2) {
        return false;
    }
    const target = graph.loop(loop, jumping ? after : enterStep, 0);
    if (jumping) {
        return target !== step && graph.points.phase(target) === afterOperation;
    }
    return target === step && graph.points.phase(target) === emptyBlock;
}

import { Departing } from "../../../src/verify/effects/waiting.js";
import { Edge, wayClosed, wayLeft } from "../../../src/core/bodies/edge.js";

export function closingJump(kind: uint32): boolean {
    let rows = proofRows();
    const loop = new Id<LoopMark>(2);
    const exit: Exit = kind === 0 ? new BreakExit(loop) : kind === 1 ? new ContinueExit(loop) : new ReturnExit(null);
    const id = proofOperation(rows, new OperationRow(at(0), new Leave(exit)));
    const body = proofBody(
        move(rows),
        new Run<Slot, BodyPool>(0, 0),
        new Run<Slot, BodyPool>(0, 0),
        null,
        new Block(0, 0),
    );
    const edge = new Edge(id, kind === 3 ? wayClosed : wayLeft);
    const reason = waitingReason(body, new Departing(edge, null, false, true, true));
    if (kind === 0) {
        return is<Breaking>(reason) && reason.loop.same(loop);
    }
    if (kind === 1) {
        return is<Continuing>(reason) && reason.loop.same(loop);
    }
    return kind === 2 ? is<Returning>(reason) : is<ClosingBody>(reason);
}
export function closeContexts(): boolean {
    const body = looping();
    let graph = new Continuations(body, true);
    const id = new Id<OperationRow>(0);
    const resume = graph.here;
    if (graph.points.hasFrames()) {
        return false;
    }
    const pending = graph.wait(id, new Returning(new Void()), resume, 0);
    const edge = new Edge(id, wayClosed);
    const waiting = graph.child(id, 0, pending);
    graph.here = waiting;
    graph.leave(edge);
    const first = graph.frame();
    if (graph.points.frameAt(first).outer !== pending) {
        return false;
    }
    const plain = graph.child(id, 0, 0);
    graph.here = plain;
    graph.leave(edge);
    const second = graph.frame();
    if (!graph.points.hasFrames() || first === second || graph.points.frameAt(second).outer !== 0) {
        return false;
    }
    graph.here = waiting;
    graph.leave(edge);
    return graph.frame() === first;
}

export function closeInsideReturn(): boolean {
    const body = looping();
    let graph = new Continuations(body, true);
    const id = new Id<OperationRow>(0);
    const outer = graph.close(id, 0);
    const resume = graph.loop(id, after, outer);
    const local = graph.wait(id, new Returning(new Void()), resume, outer);
    const step = graph.loop(id, enterStep, local);
    const kept = graph.points.frame(step);
    if (kept !== local || graph.points.frameAt(kept).outer !== outer) {
        return false;
    }
    const resumed = graph.points.frameAt(local).resume;
    if (resumed === null || resumed !== resume) {
        return false;
    }
    const enclosing = graph.points.frame(resumed);
    const cut = graph.points.frameAt(enclosing).closing;
    return enclosing === outer && cut !== null && cut.same(id);
}

import { FieldStep } from "../../../src/core/storage/place.js";
import { invalidates } from "../../../src/verify/places/conditions.js";

export function testBasis(change: uint32): boolean {
    let rows = proofRows();
    const type = new Id<TypeRow>(0);
    const slot = rows.slots.add(new Slot(localSlot, type, ownedPassing, null, rootScope()));
    let fields = new IdList<Step>();
    fields.append(rows.steps.add(new FieldStep(0, type)));
    const left = rows.places.add(new Place(slot, rows.pool.run(fields), type));
    fields.clear();
    if (change !== 2) {
        fields.append(rows.steps.add(new FieldStep(change, type)));
    }
    const changed = rows.places.add(new Place(slot, rows.pool.run(fields), type));
    const body = proofBody(
        move(rows),
        new Run<Slot, BodyPool>(0, 0),
        new Run<Slot, BodyPool>(0, 0),
        null,
        new Block(0, 0),
    );
    return invalidates(body, left, changed);
}

import { Uint32Vector } from "../../../src/base/identity/uint32-vector.js";
import { Normal } from "../../../src/core/bodies/ways.js";
import { completedRoute, leftRoute, resuming } from "../../../src/verify/state/recording.js";

// Revisit an entry with one old caller and a second caller from another
// enclosing transfer. Only the two real arrivals have matching exits.
export function returnEdges(reverse: boolean, wrong: uint32): boolean {
    const body = guarded(false);
    let graph = new Continuations(body, true);
    const id = body.rows.operation(body.root, 0);
    const reason = new Returning(new Void());
    const first = graph.child(id, 0, 0);
    const outer = graph.wait(id, reason, first, 0);
    const second = graph.child(id, 0, outer);
    let calls = new Uint32Vector(2);
    calls.append(reverse ? second : first);
    graph.enter(id, 1, reason, leftRoute, calls);
    const entry = graph.here;
    graph.resume(calls, leftRoute);
    const end = graph.here;
    if (graph.points.incoming(end) !== 1) {
        return false;
    }
    calls.append(reverse ? first : second);
    graph.enter(id, 1, reason, leftRoute, calls);
    if (entry !== graph.here) {
        return false;
    }
    if (wrong === 1) {
        calls.replace(1, entry);
    }
    graph.resume(calls, wrong === 2 ? completedRoute : leftRoute);
    if (graph.here !== end || graph.points.incoming(end) !== 2 || graph.points.incoming(entry) !== 2) {
        return false;
    }
    for (let i: uint32 = 0; i < 2; i += 1) {
        const call = graph.points.predecessor(entry, i);
        const exit = graph.points.predecessor(end, i);
        if (graph.points.from(call) !== calls.at(i) || graph.points.from(exit) !== entry) {
            return false;
        }
        const from = graph.points.mate(call);
        const to = graph.points.mate(exit);
        if (from === null || to === null || from !== calls.at(i) || to !== calls.at(i)) {
            return false;
        }
        if (graph.points.route(call) !== leftRoute || graph.points.route(exit) !== leftRoute) {
            return false;
        }
    }
    return true;
}

export function localContinuation(displaced: boolean): boolean {
    const body = looping();
    let graph = new Continuations(body, true);
    const id = new Id<OperationRow>(0);
    const first = graph.child(id, 0, 0);
    const route = displaced ? leftRoute : completedRoute;
    const reason: Returning | Normal = displaced ? new Returning(new Void()) : new Normal();
    let calls = new Uint32Vector(2);
    calls.append(first);
    graph.enter(id, 1, reason, route, calls);
    const inner = graph.here;
    graph.resume(calls, route);
    if (graph.points.phase(graph.here) !== resuming || graph.points.site(graph.here) !== first) {
        return false;
    }
    const destination = graph.here;
    const outer = graph.wait(id, new Returning(new Void()), destination, 0);
    const second = graph.child(id, 0, outer);
    calls.replace(0, second);
    graph.enter(id, 1, reason, route, calls);
    if (graph.here !== inner) {
        return false;
    }
    graph.resume(calls, route);
    if (displaced && (graph.here !== destination || graph.points.incoming(destination) !== 2)) {
        return false;
    }
    if (!displaced && (graph.frame() !== outer || graph.points.site(graph.here) !== second)) {
        return false;
    }
    const incoming = graph.points.predecessor(graph.here, displaced ? 1 : 0);
    const mate = graph.points.mate(incoming);
    return mate !== null && mate === second;
}

import { Ways } from "../../../src/core/bodies/ways.js";
import { Outcome } from "../../../src/core/bodies/verified.js";
import { acquiresRank, readableOwner } from "../../../src/verify/checks/replacements.js";
import { includesWay } from "../../../src/verify/checks/ways.js";

export function fieldOrder(first: uint32, emptied: boolean): uint32 {
    const building = unfinished();
    if (!acquiresRank(building, empty()) || !acquiresRank(building, empty())) {
        return 99;
    }
    const before = emptied ? empty() : full();
    return acquiresRank(building, before) ? 1 - first : first;
}

export function constructionBranches(): boolean {
    const mixed = joined(unfinished(), full());
    return (
        !acquiresRank(full(), empty()) &&
        acquiresRank(mixed, empty()) &&
        readableOwner(mixed) &&
        !readableOwner(joined(empty(), unfinished()))
    );
}

export function closedWay(change: uint32): boolean {
    let ways = new Ways();
    ways.add(true, false, 2);
    ways.skip();
    const id = new Id<OperationRow>(change === 4 ? 1 : 0);
    const outcome = new Outcome(true, change === 0, change === 3);
    const exit: uint32 = change === 2 ? 1 : change === 0 ? 2 : 0;
    return includesWay(ways, id, outcome, false, exit);
}

import { Begin } from "../../../src/core/operations/build.js";
import { FieldSubject } from "../../../src/verify/state/subjects.js";
import { Result } from "../../../src/core/bodies/body.js";
import { Finalizer, Leave, Protect, ReturnExit, Scope, ThrowExit } from "../../../src/core/operations/control.js";
import { ScopeMark } from "../../../src/core/storage/marks.js";
import { resultSlot } from "../../../src/core/storage/slot.js";
import { Forward } from "../../../src/verify/checks/forward.js";
import { Ownership } from "../../../src/verify/checks/ownership.js";
import { askRight, Course } from "../../../src/verify/effects/course.js";
import { Fallible } from "../../../src/verify/obligations/fallible.js";
import { conditionsOf } from "../../../src/verify/places/conditions.js";
import { Departure, Misuse } from "../../../src/verify/places/journal.js";
import { OwnerStep } from "../../../src/verify/places/lists.js";
import type { Records } from "../../../src/verify/places/records.js";
import type { State } from "../../../src/verify/state/state.js";
import type { Subject } from "../../../src/verify/state/subjects.js";
import { addField, addType, Answers, at, typeAt, Types } from "../model.tsonic.js";

function guarded(replace: boolean): Body {
    let rows = proofRows();
    rows.scopes.add(new ScopeMark());
    const inside = rows.scopes.add(new ScopeMark());
    const last = rows.scopes.add(new ScopeMark());
    const slot = rows.slots.add(new Slot(resultSlot, typeAt(1), ownedPassing, null, rootScope()));
    const error = rows.slots.add(new Slot(localSlot, typeAt(0), ownedPassing, null, rootScope()));
    const place = rows.places.add(new Place(slot, new Run<Step, BodyPool>(0, 0), typeAt(1)));
    let ids = new IdList<OperationRow>();
    ids.append(proofOperation(rows, new OperationRow(at(0), new Write(place, new Id<Constant>(0), null))));
    ids.append(proofOperation(rows, new OperationRow(at(1), new Leave(new ReturnExit(slot)))));
    const block = rows.block(ids);
    ids.clear();
    ids.append(proofOperation(rows, new OperationRow(at(2), new Scope(inside, block))));
    const body = rows.block(ids);
    ids.clear();
    if (replace) {
        ids.append(proofOperation(rows, new OperationRow(at(3), new Leave(new ThrowExit(new Id<Constant>(1))))));
    }
    const ending = rows.block(ids);
    ids.clear();
    ids.append(proofOperation(rows, new OperationRow(at(4), new Scope(last, ending))));
    const finalizer = new Finalizer(error, rows.block(ids));
    ids.clear();
    ids.append(proofOperation(rows, new OperationRow(at(5), new Protect(body, null, finalizer))));
    const root = rows.block(ids);
    const result = new Result(typeAt(1), ownedPassing);
    return proofBody(move(rows), new Run<Slot, BodyPool>(0, 0), new Run<Slot, BodyPool>(0, 0), result, root);
}

function released(records: Records, building: boolean): uint32 {
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < records.journal.count(); i += 1) {
        const row = records.journal.at(i);
        if (is<Misuse>(row)) {
            return 98;
        }
        if (!is<Departure>(row)) {
            continue;
        }
        let next = row.releases;
        while (next.position !== 0) {
            const list = records.lists.at(next);
            const id = list.step;
            const rest = list.rest;
            if (id === null || rest === null) {
                return 97;
            }
            const step = records.lists.step(id);
            if (is<OwnerStep>(step)) {
                const part = records.subjects.at(step.subject);
                const label: uint32 = is<FieldSubject>(part) ? part.position + 1 : 9;
                if (building) {
                    count = count * 10 + label;
                } else if (step.subject.position === 0) {
                    count += 1;
                }
            }
            next = rest;
        }
    }
    return count;
}

export function lostReturns(replace: boolean): uint32 {
    return runOwner(guarded(replace), false);
}

function runOwner(body: Body, building: boolean): uint32 {
    let types = new Types();
    addType(types, "nothing", false, "");
    addType(types, "release", false, "");
    addType(types, "release", false, "");
    for (let i: uint32 = 0; i < 3; i += 1) {
        addField(types, 1, "owned");
    }
    const evidence = new Answers("", types, "");
    const effects = new Effects(0);
    const course = new Course(body, effects, evidence, askRight);
    const limits = new ProjectLimits(
        new SourceLimits(1, 1000, 1000, 100),
        new AnalysisLimits(128, 10000, 100),
        new EvaluationLimits(100, 100, 1000),
    );
    let reports = new Reports(limits, new Counter(budgetWork, 10000));
    const conditions = conditionsOf(course, course.fillers, reports);
    if (conditions === null) {
        return 95;
    }
    const suppliers = new Suppliers(course.body.rows, course.fillers);
    let fallible = new Fallible(course, suppliers);
    let rule = new Ownership(course, fallible, conditions, course.fillers, null);
    let walk = new Forward<Subject, State>(body, conditions, true);
    rule.begin(walk.facts);
    if (!walk.run(course, rule, reports) || reports.stopped()) {
        return 96;
    }
    return released(rule.records, building);
}

export function receiverEnd(reverse: boolean, complete: boolean): uint32 {
    let rows = proofRows();
    rows.scopes.add(new ScopeMark());
    const slot = rows.slots.add(new Slot(resultSlot, typeAt(2), ownedPassing, null, rootScope()));
    let ids = new IdList<OperationRow>();
    ids.append(proofOperation(rows, new OperationRow(at(0), new Begin(slot, typeAt(2)))));
    const count: uint32 = complete ? 3 : 2;
    for (let i: uint32 = 0; i < count; i += 1) {
        let steps = new IdList<Step>();
        const index: uint32 = reverse && i < 2 ? 1 - i : i;
        steps.append(rows.steps.add(new FieldStep(index, typeAt(1))));
        const field = rows.places.add(new Place(slot, rows.pool.run(steps), typeAt(1)));
        ids.append(proofOperation(rows, new OperationRow(at(i + 1), new Write(field, new Id<Constant>(0), null))));
    }
    ids.append(proofOperation(rows, new OperationRow(at(4), new Leave(new ThrowExit(new Id<Constant>(1))))));
    const root = rows.block(ids);
    const result = new Result(typeAt(2), ownedPassing);
    const body = proofBody(move(rows), new Run<Slot, BodyPool>(0, 0), new Run<Slot, BodyPool>(0, 0), result, root);
    return runOwner(body, true);
}
