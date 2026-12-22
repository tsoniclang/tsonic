import { Id } from "../base/id.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Block } from "../core/block.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import { BreakExit, Choose, ContinueExit, type Exit, Leave, Loop, Protect, ReturnExit, Scope, ThrowExit } from "../core/control.js";
import { Edge, wayCompleted, wayFailed, wayLeft } from "../core/edge.js";
import { rootScope, type ScopeId } from "../core/marks.js";
import type { OperationId } from "../core/operation.js";
import { afterLoop, control, Cursor, last, loopBody, type LoopNext, loopStep, propagate } from "../core/walk.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { Delta } from "../flow/deltas.js";
import { Facts } from "../flow/facts.js";
import type { Merge } from "../flow/paths.js";
import { type Changes, changes, seed } from "../flow/seeds.js";
import { type borrow, Error, is, move, type mut, type owned,
    type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Effects } from "./effects.js";
import type { Evidence } from "./evidence.js";
import { ChooseFrame, type Frame, GuardFrame, guardBody, guardFinalizer, guardHandler, LoopFrame, Position, Purpose,
    ScopeFrame } from "./frames.js";
import { nowhere, Outcome, outcomeOf } from "./outcome.js";
import { everything, nothing } from "./recording.js";
import type { Rule } from "./rule.js";
import { Departing, gather, Wait } from "./waiting.js";

// What a walk reads and nothing changes.
export class Course {
    readonly body: borrow<Body, body>;
    readonly effects: borrow<Effects, effects>;
    readonly evidence: borrow<Evidence, evidence>;

    constructor(body: Body, effects: Effects, evidence: Evidence) {
        this.body = body;
        this.effects = effects;
        this.evidence = evidence;
    }
}

// Another path comes to a join.
function admitJoin(course: Course, operation: OperationId, cost: uint32, reports: mut<Reports>): boolean {
    if (cost === 0) return true;
    return reports.admitWork(chargeFlow, cost, course.evidence.span(course.body.rows.operations.at(operation).origin));
}

// Goes along control and calls the rule. Open operations are frames, so nesting does not use the stack of the host.
export class Forward<K, V> {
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
    // What waits for the finalizers that are open.
    private waits: List<Wait<K, V>>;
    // How many protected regions are open. Without one, an edge that leaves the body changes nothing.
    private guards: uint32;

    constructor(body: Body) {
        this.facts = new Facts<K, V>();
        this.outcomes = createList<Outcome>();
        this.frames = createList<Frame<K, V>>();
        this.at = new Cursor(body.root, 0);
        this.reached = true;
        this.learned = createList<Changes<K, V> | null>();
        this.visited = new Uint32Vector(0xffff_ffff);
        this.visits = 0;
        this.purpose = new Purpose(everything, 0, 0);
        this.waits = createList<Wait<K, V>>();
        this.guards = 0;
        for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) appendRow(this.outcomes, nowhere);
        for (let loop: uint32 = 0; loop < body.rows.loops.count(); loop += 1) {
            appendRow<Changes<K, V> | null>(this.learned, null);
            this.visited.append(0);
        }
    }

    outcome(operation: OperationId): Outcome { return rowAt(this.outcomes, operation.position); }

    // False if the work is refused.
    run<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, rule: mut<R>,
        reports: mut<Reports>): boolean {
        while (true) {
            const operation = this.reached ? this.at.current(course.body) : null;
            if (operation !== null) {
                if (!this.visit(course, operation, rule, reports)) return false;
            } else if (rowCount(this.frames) === 0) break;
            else if (!this.close(course, rule, reports)) return false;
        }
        if (this.reached) throw new Error("Control passes the end of the root block");
        return true;
    }

    private visit<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, id: OperationId,
        rule: mut<R>, reports: mut<Reports>): boolean {
        const row = course.body.rows.operations.at(id);
        if (!reports.admitWork(chargeFlow, 1, course.evidence.span(row.origin))) return false;
        if (!rule.take(this.facts, id, reports)) return false;
        const form = control(row.operation);
        if (is<Leave>(form)) return this.jump(course, id, form.exit, rule, reports);
        if (is<Scope>(form)) {
            appendRow<Frame<K, V>>(this.frames, new ScopeFrame(id, this.at.next(), form));
            this.at = new Cursor(form.body, 0);
            return true;
        }
        if (is<Choose>(form)) {
            this.choose(course, id, form);
            return true;
        }
        if (is<Loop>(form)) {
            this.enter(id, form, rule);
            return true;
        }
        if (is<Protect>(form)) {
            const place = new Position(id, this.at.next());
            const frame = new GuardFrame<K, V>(place, form, this.facts.mark(), rowCount(this.waits), this.purpose);
            appendRow<Frame<K, V>>(this.frames, move(frame));
            this.guards += 1;
            this.at = new Cursor(form.body, 0);
            return true;
        }
        return this.pass(course, id, rule, reports);
    }

    private enter<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, id: OperationId, loop: Loop, rule: mut<R>): void {
        const place = new Position(id, this.at.next());
        let frame = new LoopFrame<K, V>(place, loop, this.facts.mark(), rule.mark(), rowCount(this.waits));
        const known: borrow<Changes<K, V> | null> = rowAt(this.learned, loop.mark.position);
        if (known !== null && this.visited.at(loop.mark.position) === this.purpose.visit) seed(known, this.facts, rule);
        frame.head.collect(this.facts, rule);
        appendRow<Frame<K, V>>(this.frames, move(frame));
        this.at = new Cursor(loop.body, 0);
    }

    // An operation without blocks.
    private pass<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, id: OperationId,
        rule: mut<R>, reports: mut<Reports>): boolean {
        const outcome = outcomeOf(course.body.rows.operations.at(id).operation, course.effects);
        exchangeRow(this.outcomes, id.position, outcome);
        if (outcome.fails) {
            const mark = this.facts.mark();
            if (!this.depart(course, new Edge(id, wayFailed), rule, reports)) return false;
            this.facts.undo(mark);
        }
        if (outcome.completes) {
            if (!rule.give(this.facts, id, reports)) return false;
            this.at = this.at.next();
        } else this.reached = false;
        return true;
    }

    private choose(this: mut<Forward<K, V>>, course: Course, id: OperationId, form: Choose): void {
        const test = form.test;
        let first = form.yes;
        let other: Block | null = form.no;
        if (is<Id<Constant>>(test)) {
            if (!course.evidence.truth(test)) first = form.no;
            other = null;
        }
        appendRow<Frame<K, V>>(this.frames, new ChooseFrame<K, V>(id, this.at.next(), other, this.facts.mark()));
        this.at = new Cursor(first, 0);
    }

    private jump<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, id: OperationId, exit: Exit,
        rule: mut<R>, reports: mut<Reports>): boolean {
        exchangeRow(this.outcomes, id.position, new Outcome(is<ThrowExit>(exit), false));
        this.reached = false;
        return this.depart(course, new Edge(id, wayLeft), rule, reports);
    }

    // Goes outwards from the frames that are open until the edge arrives or waits, or leaves the body.
    private depart<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, edge: Edge, rule: mut<R>,
        reports: mut<Reports>): boolean {
        const exit = exitAt(course.body, edge);
        const failing = exit === null || is<ThrowExit>(exit);
        const jumping = exit !== null && is<BreakExit | ContinueExit>(exit);
        const inside = jumping || this.guards !== 0;
        for (let depth = rowCount(this.frames); depth > 0; depth -= 1) {
            const frame: borrow<Frame<K, V>> = rowAt(this.frames, depth - 1);
            if (is<ScopeFrame>(frame)) {
                const scope = frame.scope.mark;
                if (!this.leave(course, scope, edge, rule, reports)) return false;
                if (inside && !rule.forget(this.facts, scope, edge.operation, reports)) return false;
            } else if (is<LoopFrame<K, V>>(frame)) {
                if (exit === null || !jumping) continue;
                const to = afterLoop(frame.loop, frame.part, exit);
                if (!to.same(propagate)) return this.arrive(course, depth - 1, to, rule, reports);
            } else if (is<GuardFrame<K, V>>(frame)) {
                if (frame.holds(failing)) return this.hold(course, depth - 1, edge, rule, reports);
                const finalizer = frame.protect.finalizer;
                if (finalizer === null || !frame.part.same(guardFinalizer)) continue;
                const scope = course.body.rows.slots.at(finalizer.pending).scope;
                if (!rule.abandon(this.facts, scope, edge, reports)) return false;
            }
        }
        if (jumping) throw new Error("Jump out of a loop that is not open");
        return rule.leave(this.facts, rootScope(), edge, reports);
    }

    private leave<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, scope: ScopeId, edge: Edge,
        rule: mut<R>, reports: mut<Reports>): boolean {
        const span = course.evidence.span(course.body.rows.operations.at(edge.operation).origin);
        return reports.admitWork(chargeFlow, 1, span) && rule.leave(this.facts, scope, edge, reports);
    }

    // At a loop.
    private arrive<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, position: uint32,
        to: LoopNext, rule: mut<R>, reports: mut<Reports>): boolean {
        if (position < this.purpose.shadow) return true;
        let frame: mut<Frame<K, V>> = editRow(this.frames, position);
        if (!is<LoopFrame<K, V>>(frame)) throw new Error("Expected a loop");
        if (!admitJoin(course, frame.operation, frame.cost(to, this.facts), reports)) return false;
        frame.arrive(to, this.facts, rule);
        return true;
    }

    // At a handler, or it waits for a finalizer.
    private hold<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, position: uint32, edge: Edge,
        rule: mut<R>, reports: mut<Reports>): boolean {
        const shadow = position < this.purpose.shadow;
        let frame: mut<Frame<K, V>> = editRow(this.frames, position);
        if (!is<GuardFrame<K, V>>(frame)) throw new Error("Expected a protected region");
        const exit = exitAt(course.body, edge);
        const failing = exit === null || is<ThrowExit>(exit);
        const cost = this.facts.mark() - frame.mark;
        const handler = frame.protect.handler;
        if (handler !== null && frame.handles(failing)) {
            if (shadow) return true;
            if (!rule.arrive(this.facts, frame.operation, new Departing(edge, handler.error, true, false), reports)) return false;
            if (!admitJoin(course, frame.operation, frame.handler.cost(this.facts), reports)) return false;
            frame.handler.collect(this.facts, rule);
            return true;
        }
        const finalizer = frame.protect.finalizer;
        if (finalizer === null) throw new Error("Nothing holds the edge");
        if (!admitJoin(course, frame.operation, cost, reports)) return false;
        const returned = exit !== null && is<ReturnExit>(exit) ? course.body.result : null;
        const departing = new Departing(edge, failing ? finalizer.pending : returned, failing, true);
        const state = new Delta<K, V>(this.facts, frame.mark);
        appendRow(this.waits, new Wait<K, V>(position, departing, this.purpose.recording, shadow, move(state)));
        return true;
    }

    // The end of a scope is the normal end of its last operation.
    private end<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, frame: ScopeFrame, rule: mut<R>,
        reports: mut<Reports>): boolean {
        const operation = last(course.body, frame.scope.body);
        const scope = frame.scope.mark;
        if (operation !== null && !rule.leave(this.facts, scope, new Edge(operation, wayCompleted), reports)) return false;
        return rule.forget(this.facts, scope, frame.operation, reports);
    }

    // The current block of the innermost frame is done.
    private close<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, rule: mut<R>,
        reports: mut<Reports>): boolean {
        let frame = popRow(this.frames);
        if (is<ScopeFrame>(frame)) {
            if (this.reached && !this.end(course, frame, rule, reports)) return false;
            this.resume(frame.operation, frame.next);
            return true;
        }
        if (is<ChooseFrame<K, V>>(frame)) {
            if (this.reached && !admitJoin(course, frame.operation, frame.joined.cost(this.facts), reports)) return false;
            this.closeArm(move(frame), rule);
            return true;
        }
        if (is<GuardFrame<K, V>>(frame)) {
            this.guards -= 1;
            return this.closeGuard(course, move(frame), rule, reports);
        }
        const to = afterLoop(frame.loop, frame.part, null);
        if (this.reached && !admitJoin(course, frame.operation, frame.cost(to, this.facts), reports)) return false;
        this.closePart(move(frame), to, rule);
        return true;
    }

    private resume(this: mut<Forward<K, V>>, operation: OperationId, next: Cursor): void {
        exchangeRow(this.outcomes, operation.position, new Outcome(false, this.reached));
        this.at = next;
    }

    private closeArm<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, frame: owned<ChooseFrame<K, V>>,
        rule: mut<R>): void {
        if (this.reached) frame.joined.collect(this.facts, rule);
        const other = frame.other;
        if (other === null) {
            this.reached = frame.joined.resume(this.facts);
            this.resume(frame.operation, frame.next);
            return;
        }
        this.facts.undo(frame.joined.mark);
        this.reached = true;
        this.at = new Cursor(other, 0);
        frame.other = null;
        appendRow<Frame<K, V>>(this.frames, move(frame));
    }

    private closePart<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, frame: owned<LoopFrame<K, V>>,
        to: LoopNext, rule: mut<R>): void {
        if (this.reached) frame.arrive(to, this.facts, rule);
        if (frame.part.same(loopBody)) {
            frame.part = loopStep;
            this.reached = frame.step.resume(this.facts);
            this.at = new Cursor(frame.loop.step, 0);
        } else if (frame.again) {
            frame.restart();
            rule.rewind(frame.recorded);
            while (rowCount(this.waits) > frame.waits) popRow(this.waits);
            this.reached = frame.head.resume(this.facts);
            this.at = new Cursor(frame.loop.body, 0);
        } else {
            this.facts.undo(frame.head.mark);
            const known = changes(frame.head, this.facts);
            exchangeRow<Changes<K, V> | null>(this.learned, frame.loop.mark.position, move(known));
            this.visited.replace(frame.loop.mark.position, this.purpose.visit);
            this.reached = frame.after.resume(this.facts);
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

    private pursue<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, purpose: Purpose, rule: mut<R>): void {
        this.purpose = purpose;
        rule.record(purpose.recording);
    }

    // The body, the handler or one walk through the finalizer is done.
    private closeGuard<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course,
        frame: owned<GuardFrame<K, V>>, rule: mut<R>, reports: mut<Reports>): boolean {
        if (frame.part.same(guardFinalizer)) {
            this.pursue(frame.purpose, rule);
            if (this.reached && !frame.together() && !this.release(course, frame, rule, reports)) return false;
            frame.group += 1;
            return this.finalize(course, move(frame), rule, reports);
        }
        if (this.reached && !this.endPart(course, frame, rule, reports)) return false;
        const handler = frame.protect.handler;
        if (handler !== null && frame.part.same(guardBody) && frame.handler.reachable()) {
            frame.part = guardHandler;
            this.reached = frame.handler.resume(this.facts);
            this.reopen(move(frame), handler.body);
            return true;
        }
        const waiting = gather<K, V>(this.waits, rowCount(this.frames), frame.waits);
        frame.waiting = move(waiting);
        frame.part = guardFinalizer;
        if (!admitJoin(course, frame.operation, frame.waiting.work, reports)) return false;
        return this.finalize(course, move(frame), rule, reports);
    }

    // The body or the handler ends normally.
    private endPart<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course,
        frame: mut<GuardFrame<K, V>>, rule: mut<R>, reports: mut<Reports>): boolean {
        if (!admitJoin(course, frame.operation, frame.after.cost(this.facts), reports)) return false;
        if (frame.protect.finalizer === null) {
            frame.after.collect(this.facts, rule);
            return true;
        }
        const state = new Delta<K, V>(this.facts, frame.mark);
        const departing = new Departing(null, null, false, true);
        const position = rowCount(this.frames);
        appendRow(this.waits, new Wait<K, V>(position, departing, this.purpose.recording, false, move(state)));
        return true;
    }

    // The next walk through the finalizer, or what follows the protected region.
    private finalize<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course,
        frame: owned<GuardFrame<K, V>>, rule: mut<R>, reports: mut<Reports>): boolean {
        this.facts.undo(frame.mark);
        const finalizer = frame.protect.finalizer;
        if (finalizer === null || !frame.more()) {
            this.reached = frame.after.resume(this.facts);
            this.resume(frame.operation, frame.next);
            return true;
        }
        let recording = frame.purpose.recording;
        let shadow = frame.purpose.shadow;
        if (frame.together()) {
            frame.joined.resume(this.facts);
            recording = recording.withoutFindings();
            shadow = rowCount(this.frames) + 1;
        } else {
            if (!this.assemble(course, frame, rule, reports)) return false;
            if (!frame.alone()) recording = expected(frame) ? recording.withoutFacts() : nothing;
        }
        this.visits += 1;
        const purpose = new Purpose(recording, shadow, this.visits);
        this.pursue(purpose, rule);
        this.reached = true;
        this.reopen(move(frame), finalizer.body);
        return true;
    }

    // The state of one group. Everything that waits with it arrives at the finalizer, the first edge last.
    private assemble<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course,
        frame: mut<GuardFrame<K, V>>, rule: mut<R>, reports: mut<Reports>): boolean {
        let next: uint32 | null = frame.waiting.last(frame.group);
        frame.waiting.at(frame.waiting.last(frame.group)).state.apply(this.facts);
        while (next !== null) {
            const wait: borrow<Wait<K, V>> = frame.waiting.at(next);
            rule.record(wait.recording);
            if (wait.departing.edge !== null && !rule.arrive(this.facts, frame.operation, wait.departing, reports)) return false;
            next = frame.waiting.before(next);
        }
        rule.record(this.purpose.recording);
        if (frame.alone() || !frame.purpose.recording.facts) return true;
        if (!admitJoin(course, frame.operation, frame.joined.cost(this.facts), reports)) return false;
        frame.joined.collect(this.facts, rule);
        return true;
    }

    // The finalizer has ended normally for a group. Each member goes on from there.
    private release<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course,
        frame: mut<GuardFrame<K, V>>, rule: mut<R>, reports: mut<Reports>): boolean {
        let next: uint32 | null = frame.waiting.last(frame.group);
        while (next !== null) {
            const position: uint32 = next;
            next = frame.waiting.before(position);
            const departing = frame.waiting.at(position).departing;
            const edge = departing.edge;
            if (edge === null) {
                if (!admitJoin(course, frame.operation, frame.after.cost(this.facts), reports)) return false;
                frame.after.collect(this.facts, rule);
                continue;
            }
            const mark = this.facts.mark();
            const recording = frame.waiting.at(position).recording;
            const shadow = frame.waiting.at(position).shadow ? rowCount(this.frames) : frame.purpose.shadow;
            this.pursue(new Purpose(recording, shadow, frame.purpose.visit), rule);
            if (!rule.resume(this.facts, frame.operation, departing, reports)) return false;
            if (!this.depart(course, edge, rule, reports)) return false;
            this.facts.undo(mark);
        }
        this.pursue(frame.purpose, rule);
        return true;
    }
}

// How the source leaves. Null for an error of the operation.
function exitAt(body: Body, edge: Edge): Exit | null {
    if (!edge.way.same(wayLeft)) return null;
    const operation = body.rows.operations.at(edge.operation).operation;
    if (!is<Leave>(operation)) throw new Error("Only a leave has this edge");
    return operation.exit;
}

// Whether control can really be in the state of the group. A join of several states only helps to write down facts.
function expected<K, V>(frame: GuardFrame<K, V>): boolean {
    let next: uint32 | null = frame.waiting.last(frame.group);
    while (next !== null) {
        if (!frame.waiting.at(next).shadow) return true;
        next = frame.waiting.before(next);
    }
    return false;
}
