import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Block } from "../../core/storage/block.js";
import type { Body } from "../../core/bodies/body.js";
import {
    Advance,
    BreakExit,
    Choose,
    ContinueExit,
    Leave,
    Loop,
    Protect,
    ReturnExit,
    Scope,
    ThrowExit,
} from "../../core/operations/control.js";
import { Edge, wayClosed, wayCompleted, wayFailed, wayLeft } from "../../core/bodies/edge.js";
import { rootScope, type ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import {
    afterLoop,
    control,
    Cursor,
    last,
    loopBody,
    type LoopNext,
    loopStep,
    propagate,
    advanceWaits,
    suspends,
} from "../../core/bodies/walk.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Facts } from "../../flow/facts.js";
import type { Merge } from "../../flow/paths.js";
import { type Changes, changes, seed } from "../../flow/seeds.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import {
    appendRow,
    createList,
    editRow,
    exchangeRow,
    type List,
    popRow,
    rowAt,
    rowCount,
} from "../../platform/list.js";
import type { Conditions } from "../places/conditions.js";
import type { Course } from "../effects/course.js";
import {
    ChooseFrame,
    Entry,
    type Frame,
    guardBody,
    guardFinalizer,
    GuardFrame,
    guardHandler,
    LoopFrame,
    Position,
    Purpose,
    ScopeFrame,
} from "../effects/frames.js";
import { Outcome } from "../../core/bodies/verified.js";
import { advanceOutcome, entered, nowhere, outcomeOf } from "../effects/outcome.js";
import { Continuations, routeOf, waitingReason } from "./continuations.js";
import {
    afterOperation,
    completedRoute,
    endedRoute,
    everything,
    leftRoute,
    noRoute,
    Points,
    yesRoute,
} from "../state/recording.js";
import { returnOf } from "../state/returns.js";
import type { Rule } from "../effects/rule.js";
import { Departing, gather, Passage, passage, Wait } from "../effects/waiting.js";

// Work that belongs to the operation. False if it is refused.
function admitted(course: Course, operation: OperationId, cost: uint32, reports: mut<Reports>): boolean {
    if (cost === 0 || reports.spend(cost)) {
        return true;
    }
    return reports.admitWork(chargeFlow, cost, course.evidence.span(course.body.rows.operations.at(operation).origin));
}

// The state of an edge that waits for the finalizer of the frame. Null if the work is refused.
function kept<K, V>(
    course: Course,
    frame: mut<GuardFrame<K, V>>,
    facts: Facts<K, V>,
    reports: mut<Reports>,
): uint32 | null {
    const since = frame.since(facts);
    if (since !== null && !admitted(course, frame.operation, since, reports)) {
        return null;
    }
    if (since === null || !frame.again(facts)) {
        if (!admitted(course, frame.operation, frame.whole(facts), reports)) {
            return null;
        }
        frame.keep(facts);
    }
    return rowCount(frame.states) - 1;
}

// A scope whose releases can fail on this way out, and how many frames are around it.
class Spilling implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly way: Passage;
    readonly depth: uint32;

    constructor(scope: ScopeId, way: Passage, depth: uint32) {
        this.scope = scope;
        this.way = way;
        this.depth = depth;
    }
}

// Goes along control and calls the rule. Open operations are frames, so nesting does not use the stack of the host.
export class Forward<K, V> {
    private readonly conditions: borrow<Conditions, conditions>;
    facts: Facts<K, V>;
    outcomes: List<Outcome>;
    private frames: List<Frame<K, V>>;
    private at: Cursor;
    private reached: boolean;
    // What the last visit of each loop has learned, and which visit that was.
    private learned: List<Changes<K, V> | null>;
    private visited: Uint32Vector;
    private visits: uint32;
    private purpose: Purpose;
    private graph: Continuations;
    // What waits for the finalizers that are open.
    private waits: List<Wait>;
    // How many protected regions are open. Without one, an edge that leaves the body changes nothing.
    private guards: uint32;
    // How many keys of the facts have their end.
    private limited: uint32;

    constructor(body: Body, conditions: Conditions, predecessors: boolean) {
        this.conditions = conditions;
        this.facts = new Facts<K, V>();
        this.outcomes = createList<Outcome>();
        this.frames = createList<Frame<K, V>>();
        this.at = new Cursor(body.root, 0);
        this.reached = true;
        this.learned = createList<Changes<K, V> | null>();
        this.visited = new Uint32Vector(0xffff_ffff);
        this.visits = 0;
        this.purpose = new Purpose(everything, 0);
        this.graph = new Continuations(body, predecessors);
        this.waits = createList<Wait>();
        this.guards = 0;
        this.limited = 0;
        for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
            appendRow(this.outcomes, nowhere);
        }
        for (let loop: uint32 = 0; loop < body.rows.loops.count(); loop += 1) {
            appendRow<Changes<K, V> | null>(this.learned, null);
            this.visited.append(0);
        }
    }

    takePoints(this: owned<Forward<K, V>>): Points {
        const empty = new Points(false);
        const points = move(this.graph.points);
        this.graph.points = move(empty);
        return move(points);
    }

    outcome(operation: OperationId): Outcome {
        return rowAt(this.outcomes, operation.position);
    }

    // False if the work is refused.
    run<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        while (true) {
            const operation = this.reached ? this.at.current(course.body) : null;
            if (operation !== null) {
                if (!this.visit(course, operation, rule, reports)) {
                    return false;
                }
            } else if (rowCount(this.frames) === 0) {
                break;
            } else if (!this.close(course, rule, reports)) {
                return false;
            }
        }
        if (this.reached) {
            throw new Error("Control passes the end of the root block");
        }
        return true;
    }

    // Before a join: the operation after which each new key says nothing.
    private limit<R extends Rule<K, V>>(this: mut<Forward<K, V>>, rule: R): void {
        const count = this.facts.count();
        for (let slot = this.limited; slot < count; slot += 1) {
            const key = this.facts.keyAt(slot);
            const end = rule.end(key);
            if (end !== null) {
                this.facts.limit(slot, end.position);
            }
        }
        this.limited = count;
    }

    private visit<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        id: OperationId,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        const row = course.body.rows.operations.at(id);
        if (!admitted(course, id, 1, reports)) {
            return false;
        }
        this.graph.before(id);
        rule.record(this.graph.record(false, false));
        if (!rule.skips(id) && !rule.take(this.facts, id, reports)) {
            return false;
        }
        if (!this.outcome(id).reached) {
            exchangeRow(this.outcomes, id.position, entered);
        }
        const form = control(row.operation);
        if (is<Leave>(form)) {
            return this.jump(course, id, is<ThrowExit>(form.exit), rule, reports);
        }
        if (is<Scope>(form)) {
            appendRow<Frame<K, V>>(this.frames, new ScopeFrame(id, this.at.next(), form));
            this.graph.start(id, 0, completedRoute);
            this.at = new Cursor(form.body, 0);
            return true;
        }
        if (is<Choose>(form)) {
            if (course.before()) {
                this.reached = false;
                return true;
            }
            const taken = this.choose(id, form);
            this.graph.start(id, taken ? 0 : 1, taken ? yesRoute : noRoute);
            rule.record(this.graph.record(false, false));
            rule.enter(this.facts, id, taken);
            return admitted(course, id, this.conditions.way(id, taken).count, reports);
        }
        if (is<Loop>(form)) {
            this.enter(id, form, rule);
            return true;
        }
        if (is<Protect>(form)) {
            const place = new Position(id, this.at.next(), this.graph.frame());
            const inner = last(course.body, form.body);
            const start: uint32 = inner === null ? 0 : inner.position + 1;
            const frame = new GuardFrame<K, V>(
                place,
                form,
                new Entry(start, this.facts.mark(), rowCount(this.waits)),
                this.purpose,
            );
            appendRow<Frame<K, V>>(this.frames, move(frame));
            this.guards += 1;
            this.graph.start(id, 0, completedRoute);
            this.at = new Cursor(form.body, 0);
            return true;
        }
        return is<Advance>(form) ? this.advance(course, id, form, rule, reports) : this.pass(course, id, rule, reports);
    }

    private enter<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        id: OperationId,
        loop: Loop,
        rule: mut<R>,
    ): void {
        const place = new Position(id, this.at.next(), this.graph.frame());
        let frame = new LoopFrame<K, V>(place, loop, this.facts.mark(), rule.mark(), rowCount(this.waits));
        const known: borrow<Changes<K, V> | null> = rowAt(this.learned, loop.mark.position);
        if (known !== null && this.visited.at(loop.mark.position) === this.purpose.visit) {
            seed(known, this.facts, rule);
        }
        this.limit(rule);
        frame.head.collect(this.facts, rule);
        appendRow<Frame<K, V>>(this.frames, move(frame));
        this.graph.start(id, 0, completedRoute);
        this.at = new Cursor(loop.body, 0);
    }

    // An operation without blocks.
    private pass<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        id: OperationId,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        const operation = course.body.rows.operations.at(id).operation;
        const ordinary = outcomeOf(course, operation);
        const outcome =
            !ordinary.fails && course.body.rows.joinedCall(id)
                ? new Outcome(ordinary.reached, true, ordinary.completes)
                : ordinary;
        const spills = !rule.skips(id) && rule.spills(null, id);
        exchangeRow(this.outcomes, id.position, outcome);
        if (
            outcome.fails &&
            !this.branch(course, new Passage(new Edge(id, wayFailed), null, false, false), rule, reports)
        ) {
            return false;
        }
        if (
            suspends(operation) &&
            !this.branch(course, new Passage(new Edge(id, wayClosed), null, true, false), rule, reports)
        ) {
            return false;
        }
        if (outcome.completes) {
            this.graph.prepare(id, operation);
            const source = this.graph.here;
            this.graph.finished(id);
            rule.record(this.graph.record(false, false));
            if (!rule.skips(id) && !rule.give(this.facts, id, reports)) {
                return false;
            }
            if (spills && !suspends(operation)) {
                const success = this.graph.here;
                this.graph.here = source;
                const failed = new Passage(new Edge(id, wayFailed), null, false, true);
                if (!this.branch(course, failed, rule, reports)) {
                    return false;
                }
                this.graph.here = success;
            }
            this.at = this.at.next();
        } else {
            this.reached = false;
        }
        return true;
    }

    // The way with an item is the first arm, and has no operations of its own.
    private advance<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        id: OperationId,
        form: Advance,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        const outcome = advanceOutcome(course, form);
        exchangeRow(this.outcomes, id.position, outcome);
        if (
            outcome.fails &&
            !this.branch(course, new Passage(new Edge(id, wayFailed), null, false, false), rule, reports)
        ) {
            return false;
        }
        if (
            advanceWaits(form) &&
            !this.branch(course, new Passage(new Edge(id, wayClosed), null, true, false), rule, reports)
        ) {
            return false;
        }
        appendRow<Frame<K, V>>(
            this.frames,
            new ChooseFrame<K, V>(id, this.at.next(), form.end, this.facts.mark(), this.graph.here),
        );
        this.graph.finished(id);
        rule.record(this.graph.record(false, false));
        this.at = new Cursor(new Block(0, 0), 0);
        return rule.give(this.facts, id, reports);
    }

    // An edge that goes out from here, while control also goes on.
    private branch<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        edge: Passage | Spilling,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        const mark = this.facts.mark();
        const depth = is<Spilling>(edge) ? edge.depth : rowCount(this.frames);
        const source = this.graph.here;
        const way = is<Spilling>(edge) ? edge.way : edge;
        const close = way.edge.way.same(wayClosed) && rule.spills(null, way.edge.operation);
        if (way.failedEnd) {
            this.graph.failed(is<Spilling>(edge) ? edge.scope.position + 1 : 0);
        } else {
            this.graph.leave(way.edge);
        }
        if (close) {
            const closed = this.graph.here;
            this.graph.failed(0);
            if (!this.depart(course, way.released(), depth, rule, reports)) {
                return false;
            }
            this.facts.undo(mark);
            this.graph.here = closed;
        }
        if (!this.depart(course, way, depth, rule, reports)) {
            return false;
        }
        this.facts.undo(mark);
        this.graph.here = source;
        rule.record(this.graph.record(false, false));
        return true;
    }

    // Answers which arm comes first.
    private choose(this: mut<Forward<K, V>>, id: OperationId, form: Choose): boolean {
        const yes = this.conditions.way(id, true).reached;
        const other = yes && this.conditions.way(id, false).reached ? form.no : null;
        appendRow<Frame<K, V>>(
            this.frames,
            new ChooseFrame<K, V>(id, this.at.next(), other, this.facts.mark(), this.graph.here),
        );
        this.at = new Cursor(yes ? form.yes : form.no, 0);
        return yes;
    }

    private jump<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        id: OperationId,
        fails: boolean,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        exchangeRow(this.outcomes, id.position, new Outcome(true, fails, false));
        this.reached = false;
        const depth = rowCount(this.frames);
        const edge = new Edge(id, wayLeft);
        this.graph.leave(edge);
        return this.depart(course, passage(course.body, edge, false), depth, rule, reports);
    }

    // Goes outwards from the frame at this depth until the edge arrives or waits, or leaves the body.
    private depart<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        start: Passage,
        from: uint32,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        const exit = start.exit;
        const jumping = exit !== null && is<BreakExit | ContinueExit>(exit);
        const inside = jumping || this.guards !== 0;
        let way = start;
        rule.record(this.graph.record(way.failedEnd, way.closing));
        this.limit(rule);
        for (let depth = from; depth > 0; depth -= 1) {
            const frame: borrow<Frame<K, V>> = rowAt(this.frames, depth - 1);
            if (is<ScopeFrame>(frame)) {
                const scope = frame.scope.mark;
                if (!this.leave(course, scope, way.edge, rule, reports)) {
                    return false;
                }
                if (
                    way.whole() &&
                    rule.spills(scope, way.edge.operation) &&
                    !this.spill(course, new Spilling(scope, way, depth - 1), rule, reports)
                ) {
                    return false;
                }
                if (inside && !rule.quit(this.facts, scope, way.edge.operation, reports)) {
                    return false;
                }
            } else if (is<LoopFrame<K, V>>(frame)) {
                if (exit === null || !jumping) {
                    continue;
                }
                const to = afterLoop(frame.loop, frame.part, exit);
                if (!to.same(propagate)) {
                    return this.arrive(course, depth - 1, to, rule, reports);
                }
            } else if (is<GuardFrame<K, V>>(frame)) {
                if (frame.closes()) {
                    way = way.closed();
                    rule.record(this.graph.record(way.failedEnd, true));
                }
                if (frame.holds(way.failing && !way.closing)) {
                    const scope = frame.inside(course.body);
                    return (
                        this.lose(course, scope, way, rule, reports) && this.hold(course, depth - 1, way, rule, reports)
                    );
                }
                const finalizer = frame.protect.finalizer;
                if (finalizer === null || !frame.part.same(guardFinalizer)) {
                    continue;
                }
                const scope = course.body.rows.slots.at(finalizer.pending).scope;
                const pending = frame.current().departing;
                const slot = pending.slot;
                if (!pending.failing && slot !== null && !rule.abandon(this.facts, scope, way.edge, slot, reports)) {
                    return false;
                }
            }
        }
        if (jumping) {
            throw new Error("Jump out of a loop that is not open");
        }
        if (!rule.leave(this.facts, rootScope(), way.edge, reports)) {
            return false;
        }
        if (!this.lose(course, rootScope(), way, rule, reports)) {
            return false;
        }
        const source = this.graph.here;
        this.graph.exit(way.edge);
        if (!way.whole() || !rule.spills(rootScope(), way.edge.operation)) {
            return true;
        }
        this.graph.here = source;
        this.graph.failed(rootScope().position + 1);
        rule.record(this.graph.record(true, way.closing));
        const failed = way.released();
        if (!this.lose(course, rootScope(), failed, rule, reports)) {
            return false;
        }
        this.graph.exit(failed.edge);
        return true;
    }

    // Lose a displaced return after ordinary cleanup where its error stops, including at the root.
    private lose<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        scope: ScopeId,
        way: Passage,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        const edge = way.edge;
        const exit = way.failedEnd ? returnOf(course.body, edge.operation) : null;
        return exit === null || exit.value === null || rule.lose(this.facts, scope, edge, exit.value, reports);
    }

    // A release of the scope has failed. The scope is gone, and the error takes the place of the edge.
    private spill<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        from: Spilling,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        const mark = this.facts.mark();
        const operation = from.way.edge.operation;
        if (!rule.quit(this.facts, from.scope, operation, reports)) {
            return false;
        }
        const source = this.graph.here;
        this.graph.failed(from.scope.position + 1);
        if (!this.depart(course, from.way.released(), from.depth, rule, reports)) {
            return false;
        }
        this.facts.undo(mark);
        this.graph.here = source;
        rule.record(this.graph.record(from.way.failedEnd, from.way.closing));
        return true;
    }

    private leave<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        scope: ScopeId,
        edge: Edge,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        return admitted(course, edge.operation, 1, reports) && rule.leave(this.facts, scope, edge, reports);
    }

    // At a loop.
    private arrive<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        position: uint32,
        to: LoopNext,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        let frame: mut<Frame<K, V>> = editRow(this.frames, position);
        if (!is<LoopFrame<K, V>>(frame)) {
            throw new Error("Expected a loop");
        }
        if (!admitted(course, frame.operation, frame.cost(to, this.facts), reports)) {
            return false;
        }
        const target = this.graph.loop(frame.operation, to, frame.context);
        this.graph.link(target, leftRoute);
        frame.arrive(to, this.facts, rule);
        return true;
    }

    // At a handler, or it waits for a finalizer.
    private hold<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        position: uint32,
        way: Passage,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        let frame: mut<Frame<K, V>> = editRow(this.frames, position);
        if (!is<GuardFrame<K, V>>(frame)) {
            throw new Error("Expected a protected region");
        }
        const handler = frame.protect.handler;
        if (handler !== null && frame.handles(way.failing && !way.closing)) {
            const target = this.graph.child(frame.operation, 1, frame.context);
            this.graph.link(target, routeOf(way.edge));
            if (
                !rule.arrive(
                    this.facts,
                    frame.operation,
                    new Departing(way.edge, handler.error, true, false, false),
                    reports,
                )
            ) {
                return false;
            }
            if (!admitted(course, frame.operation, frame.handler.cost(this.facts), reports)) {
                return false;
            }
            frame.handler.collect(this.facts, rule);
            return true;
        }
        const finalizer = frame.protect.finalizer;
        if (finalizer === null) {
            throw new Error("A pending exit has neither a matching handler nor a finalizer");
        }
        const state = kept(course, frame, this.facts, reports);
        if (state === null) {
            return false;
        }
        const exit = way.exit;
        const returned = is<ReturnExit>(exit) ? exit.value : null;
        const departing = new Departing(
            way.edge,
            way.failing ? finalizer.pending : returned,
            way.failing,
            way.closing,
            true,
        );
        appendRow(
            this.waits,
            new Wait(position, departing, this.graph.record(way.failedEnd, way.closing), state, this.graph.local()),
        );
        return true;
    }

    // The end of a scope is the normal end of its last operation.
    private end<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        frame: ScopeFrame,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        const operation = last(course.body, frame.scope.body) ?? frame.operation;
        const scope = frame.scope.mark;
        rule.record(this.graph.record(false, false));
        if (!rule.leave(this.facts, scope, new Edge(operation, wayCompleted), reports)) {
            return false;
        }
        const spills = rule.spills(scope, operation);
        if (!rule.forget(this.facts, scope, frame.operation, reports)) {
            return false;
        }
        const failed = new Passage(new Edge(operation, wayFailed), null, false, true);
        const depth = rowCount(this.frames);
        if (spills && !this.branch(course, new Spilling(scope, failed, depth), rule, reports)) {
            return false;
        }
        this.graph.finished(frame.operation);
        return true;
    }

    // The current block of the innermost frame is done.
    private close<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        this.limit(rule);
        let frame = popRow(this.frames);
        if (is<ScopeFrame>(frame)) {
            if (this.reached && !this.end(course, frame, rule, reports)) {
                return false;
            }
            this.resume(frame.operation, frame.next);
            return true;
        }
        if (is<ChooseFrame<K, V>>(frame)) {
            if (this.reached && !admitted(course, frame.operation, frame.joined.cost(this.facts), reports)) {
                return false;
            }
            this.closeArm(course.body, move(frame), rule);
            return true;
        }
        if (is<GuardFrame<K, V>>(frame)) {
            this.guards -= 1;
            return this.closeGuard(course, move(frame), rule, reports);
        }
        const to = afterLoop(frame.loop, frame.part, null);
        if (this.reached && !admitted(course, frame.operation, frame.cost(to, this.facts), reports)) {
            return false;
        }
        this.closePart(move(frame), to, rule);
        return true;
    }

    private resume(this: mut<Forward<K, V>>, operation: OperationId, next: Cursor): void {
        // Only an `Advance` can fail or be closed by itself.
        const own = rowAt(this.outcomes, operation.position);
        const outcome = new Outcome(true, own.fails, this.reached || own.completes);
        exchangeRow(this.outcomes, operation.position, outcome);
        this.at = next;
    }

    private closeArm<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        body: Body,
        frame: owned<ChooseFrame<K, V>>,
        rule: mut<R>,
    ): void {
        if (this.reached) {
            this.graph.finished(frame.operation);
            frame.joined.collect(this.facts, rule);
        }
        const other = frame.other;
        if (other === null) {
            this.reached = frame.joined.resume(this.facts);
            const context = this.graph.points.frame(frame.source);
            if (this.reached) {
                this.graph.here = this.graph.points.point(frame.operation.position, afterOperation, context);
            }
            this.resume(frame.operation, frame.next);
            return;
        }
        this.facts.undo(frame.joined.mark);
        this.reached = true;
        this.at = new Cursor(other, 0);
        frame.other = null;
        this.graph.here = frame.source;
        const advance = is<Advance>(body.rows.operations.at(frame.operation).operation);
        this.graph.start(frame.operation, advance ? 0 : 1, advance ? endedRoute : noRoute);
        rule.record(this.graph.record(false, false));
        rule.enter(this.facts, frame.operation, false);
        appendRow<Frame<K, V>>(this.frames, move(frame));
    }

    private closePart<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        frame: owned<LoopFrame<K, V>>,
        to: LoopNext,
        rule: mut<R>,
    ): void {
        if (this.reached) {
            const target = this.graph.loop(frame.operation, to, frame.context);
            this.graph.link(target, completedRoute);
            frame.arrive(to, this.facts, rule);
        }
        if (frame.part.same(loopBody)) {
            frame.part = loopStep;
            this.reached = frame.step.resume(this.facts);
            const entry = this.graph.child(frame.operation, 1, frame.context);
            this.graph.here = entry;
            this.at = new Cursor(frame.loop.step, 0);
        } else if (frame.again) {
            frame.restart();
            rule.rewind(frame.recorded);
            while (rowCount(this.waits) > frame.waits) {
                popRow(this.waits);
            }
            this.reached = frame.head.resume(this.facts);
            const entry = this.graph.child(frame.operation, 0, frame.context);
            this.graph.here = entry;
            this.at = new Cursor(frame.loop.body, 0);
        } else {
            this.facts.undo(frame.head.mark);
            const known = changes(frame.head, this.facts);
            exchangeRow<Changes<K, V> | null>(this.learned, frame.loop.mark.position, move(known));
            this.visited.replace(frame.loop.mark.position, this.purpose.visit);
            this.reached = frame.after.resume(this.facts);
            if (this.reached) {
                this.graph.here = this.graph.points.point(frame.operation.position, afterOperation, frame.context);
            }
            this.resume(frame.operation, frame.next);
            return;
        }
        appendRow<Frame<K, V>>(this.frames, move(frame));
    }

    private reopen(this: mut<Forward<K, V>>, frame: owned<GuardFrame<K, V>>, block: Block): void {
        appendRow<Frame<K, V>>(this.frames, move(frame));
        this.guards += 1;
        this.at = new Cursor(block, 0);
    }

    // The body, the handler or one walk through the finalizer is done.
    private closeGuard<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        frame: owned<GuardFrame<K, V>>,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        if (frame.part.same(guardFinalizer)) {
            this.purpose = frame.purpose;
            if (this.reached && !this.release(course, frame, rule, reports)) {
                return false;
            }
            frame.group += 1;
            return this.finalize(course, move(frame), rule, reports);
        }
        if (this.reached && !this.endPart(course, frame, rule, reports)) {
            return false;
        }
        const handler = frame.protect.handler;
        if (handler !== null && frame.part.same(guardBody) && frame.handler.reachable()) {
            frame.part = guardHandler;
            this.reached = frame.handler.resume(this.facts);
            const entry = this.graph.child(frame.operation, 1, frame.context);
            this.graph.here = entry;
            this.reopen(move(frame), handler.body);
            return true;
        }
        const work = rowCount(this.waits) - frame.waits;
        const waiting = gather(this.waits, rowCount(this.frames), frame.waits);
        frame.waiting = move(waiting);
        frame.part = guardFinalizer;
        if (!admitted(course, frame.operation, work, reports)) {
            return false;
        }
        return this.finalize(course, move(frame), rule, reports);
    }

    // The body or the handler ends normally.
    private endPart<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        frame: mut<GuardFrame<K, V>>,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        if (frame.protect.finalizer === null) {
            if (!admitted(course, frame.operation, frame.after.cost(this.facts), reports)) {
                return false;
            }
            this.graph.finished(frame.operation);
            frame.after.collect(this.facts, rule);
            return true;
        }
        const state = kept(course, frame, this.facts, reports);
        if (state === null) {
            return false;
        }
        const departing = new Departing(null, null, false, false, true);
        const position = rowCount(this.frames);
        appendRow(
            this.waits,
            new Wait(position, departing, this.graph.record(false, false), state, this.graph.local()),
        );
        return true;
    }

    // The next walk through the finalizer, or what follows the protected region.
    private finalize<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        frame: owned<GuardFrame<K, V>>,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        this.facts.undo(frame.mark);
        const finalizer = frame.protect.finalizer;
        if (finalizer === null || !frame.more()) {
            this.reached = frame.after.resume(this.facts);
            if (this.reached) {
                this.graph.here = this.graph.points.point(frame.operation.position, afterOperation, frame.context);
            }
            this.resume(frame.operation, frame.next);
            return true;
        }
        const wait = frame.current();
        const active = wait.departing;
        rowAt(frame.states, wait.state).apply(this.facts);
        rule.record(wait.recording);
        if (!rule.arrive(this.facts, frame.operation, active, reports)) {
            return false;
        }
        const ordinal: uint32 = frame.protect.handler === null ? 1 : 2;
        this.graph.enter(
            frame.operation,
            ordinal,
            waitingReason(course.body, active),
            routeOf(active.edge),
            rowAt(frame.waiting, frame.group).callers,
        );
        this.visits += 1;
        this.purpose = new Purpose(this.graph.record(false, false), this.visits);
        rule.record(this.purpose.recording);
        this.reached = true;
        this.reopen(move(frame), finalizer.body);
        return true;
    }

    // Only the caller of this entry receives the finalizer's normal return.
    private release<R extends Rule<K, V> & Merge<K, V>>(
        this: mut<Forward<K, V>>,
        course: Course,
        frame: mut<GuardFrame<K, V>>,
        rule: mut<R>,
        reports: mut<Reports>,
    ): boolean {
        const wait = frame.current();
        const active = wait.departing;
        const edge = active.edge;
        this.graph.resume(rowAt(frame.waiting, frame.group).callers, routeOf(edge));
        rule.record(this.graph.record(wait.recording.failedEnd, active.closing));
        if (edge === null) {
            if (!admitted(course, frame.operation, frame.after.cost(this.facts), reports)) {
                return false;
            }
            this.graph.finished(frame.operation);
            frame.after.collect(this.facts, rule);
            return true;
        }
        if (!rule.resume(this.facts, frame.operation, active, reports)) {
            return false;
        }
        const way = wait.recording.failedEnd
            ? new Passage(edge, null, active.closing, true)
            : passage(course.body, edge, active.closing);
        const depth = rowCount(this.frames);
        return this.depart(course, way, depth, rule, reports);
    }
}
