import { Id } from "../base/id.js";
import type { Block } from "../core/block.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import { BreakExit, Choose, ContinueExit, type Exit, Leave, Loop, Protect, Scope, ThrowExit } from "../core/control.js";
import { Edge, wayCompleted, wayFailed, wayLeft } from "../core/edge.js";
import { rootScope } from "../core/marks.js";
import type { OperationId } from "../core/operation.js";
import { after as afterwards, afterLoop, control, Cursor, enterStep, last, loopBody, type LoopNext, type LoopPart, loopStep,
    propagate } from "../core/walk.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { Facts } from "../flow/facts.js";
import { type Merge, Paths } from "../flow/paths.js";
import { type Changes, changes, seed } from "../flow/seeds.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type owned,
    type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Effects } from "./effects.js";
import type { Evidence } from "./evidence.js";
import { nowhere, Outcome, outcomeOf } from "./outcome.js";
import type { Rule } from "./rule.js";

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

// Each frame is an operation whose blocks are being walked, and where control goes on after it.
class ScopeFrame implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly next: Cursor;
    readonly scope: Scope;

    constructor(operation: OperationId, next: Cursor, scope: Scope) {
        this.operation = operation;
        this.next = next;
        this.scope = scope;
    }
}

class ChooseFrame<K, V> {
    readonly operation: OperationId;
    readonly next: Cursor;
    // The arm that is still to be walked.
    other: Block | null;
    joined: Paths<K, V>;

    constructor(operation: OperationId, next: Cursor, other: Block | null, mark: uint32) {
        this.operation = operation;
        this.next = next;
        this.other = other;
        this.joined = new Paths<K, V>(mark);
    }
}

class LoopFrame<K, V> {
    readonly operation: OperationId;
    readonly next: Cursor;
    readonly loop: Loop;
    part: LoopPart;
    // The start of the body, from the entry and all ways back.
    head: Paths<K, V>;
    step: Paths<K, V>;
    after: Paths<K, V>;
    // A way back has changed the start of the body in this round.
    again: boolean;
    // What the rule had recorded before the first round.
    readonly recorded: uint32;

    constructor(operation: OperationId, next: Cursor, loop: Loop, mark: uint32, recorded: uint32) {
        this.operation = operation;
        this.next = next;
        this.loop = loop;
        this.part = loopBody;
        this.head = new Paths<K, V>(mark);
        this.step = new Paths<K, V>(mark);
        this.after = new Paths<K, V>(mark);
        this.again = false;
        this.recorded = recorded;
    }

    cost(to: LoopNext, facts: Facts<K, V>): uint32 {
        if (to.same(enterStep)) return this.step.cost(facts);
        return to.same(afterwards) ? this.after.cost(facts) : this.head.cost(facts);
    }

    // Control arrives from inside the loop.
    arrive<R extends Merge<K, V>>(this: mut<LoopFrame<K, V>>, to: LoopNext, facts: Facts<K, V>, rule: mut<R>): void {
        if (to.same(enterStep)) this.step.collect(facts, rule);
        else if (to.same(afterwards)) this.after.collect(facts, rule);
        else if (this.head.collect(facts, rule)) this.again = true;
    }

    restart(this: mut<LoopFrame<K, V>>): void {
        this.part = loopBody;
        this.step = new Paths<K, V>(this.head.mark);
        this.after = new Paths<K, V>(this.head.mark);
        this.again = false;
    }
}

type Frame<K, V> = ScopeFrame | ChooseFrame<K, V> | LoopFrame<K, V>;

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
    // What the last visit of each loop has learned.
    private learned: List<Changes<K, V> | null>;

    constructor(body: Body) {
        this.facts = new Facts<K, V>();
        this.outcomes = createList<Outcome>();
        this.frames = createList<Frame<K, V>>();
        this.at = new Cursor(body.root, 0);
        this.reached = true;
        this.learned = createList<Changes<K, V> | null>();
        for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) appendRow(this.outcomes, nowhere);
        for (let loop: uint32 = 0; loop < body.rows.loops.count(); loop += 1) appendRow<Changes<K, V> | null>(this.learned, null);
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
        if (is<Protect>(form)) throw new Error("Protected regions come with failure");
        return this.pass(course, id, rule, reports);
    }

    private enter<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, id: OperationId, loop: Loop, rule: mut<R>): void {
        let frame = new LoopFrame<K, V>(id, this.at.next(), loop, this.facts.mark(), rule.mark());
        const known: borrow<Changes<K, V> | null> = rowAt(this.learned, loop.mark.position);
        if (known !== null) seed(known, this.facts, rule);
        frame.head.collect(this.facts, rule);
        appendRow<Frame<K, V>>(this.frames, move(frame));
        this.at = new Cursor(loop.body, 0);
    }

    // An operation without blocks.
    private pass<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, id: OperationId,
        rule: mut<R>, reports: mut<Reports>): boolean {
        const outcome = outcomeOf(course.body.rows.operations.at(id).operation, course.effects);
        exchangeRow(this.outcomes, id.position, outcome);
        if (outcome.fails && !this.unwind(course, new Edge(id, wayFailed), rule, reports)) return false;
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

    // Out of every scope that is open.
    private unwind<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, edge: Edge, rule: mut<R>,
        reports: mut<Reports>): boolean {
        const span = course.evidence.span(course.body.rows.operations.at(edge.operation).origin);
        for (let depth = rowCount(this.frames); depth > 0; depth -= 1) {
            const frame: borrow<Frame<K, V>> = rowAt(this.frames, depth - 1);
            if (!is<ScopeFrame>(frame)) continue;
            if (!reports.admitWork(chargeFlow, 1, span)) return false;
            if (!rule.leave(this.facts, frame.scope.mark, edge, reports)) return false;
        }
        return rule.leave(this.facts, rootScope(), edge, reports);
    }

    private jump<R extends Rule<K, V> & Merge<K, V>>(this: mut<Forward<K, V>>, course: Course, id: OperationId, exit: Exit,
        rule: mut<R>, reports: mut<Reports>): boolean {
        exchangeRow(this.outcomes, id.position, new Outcome(is<ThrowExit>(exit), false));
        this.reached = false;
        const edge = new Edge(id, wayLeft);
        if (!is<BreakExit | ContinueExit>(exit)) return this.unwind(course, edge, rule, reports);
        const span = course.evidence.span(course.body.rows.operations.at(id).origin);
        for (let depth = rowCount(this.frames); depth > 0; depth -= 1) {
            let frame: mut<Frame<K, V>> = editRow(this.frames, depth - 1);
            if (is<ScopeFrame>(frame)) {
                if (!reports.admitWork(chargeFlow, 1, span)) return false;
                if (!rule.leave(this.facts, frame.scope.mark, edge, reports)) return false;
                if (!rule.forget(this.facts, frame.scope.mark, id, reports)) return false;
            } else if (is<LoopFrame<K, V>>(frame)) {
                const to = afterLoop(frame.loop, frame.part, exit);
                if (to.same(propagate)) continue;
                if (!admitJoin(course, id, frame.cost(to, this.facts), reports)) return false;
                frame.arrive(to, this.facts, rule);
                return true;
            }
        }
        throw new Error("Jump out of a loop that is not open");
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
            this.reached = frame.head.resume(this.facts);
            this.at = new Cursor(frame.loop.body, 0);
        } else {
            this.facts.undo(frame.head.mark);
            const known = changes(frame.head, this.facts);
            exchangeRow<Changes<K, V> | null>(this.learned, frame.loop.mark.position, move(known));
            this.reached = frame.after.resume(this.facts);
            this.resume(frame.operation, frame.next);
            return;
        }
        appendRow<Frame<K, V>>(this.frames, move(frame));
    }
}
