import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Edge, wayClosed, wayCompleted, wayFailed } from "../../core/bodies/edge.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import { Action, type ActionId, ByFlag, Install, Lose, RunEnd, Select } from "../../core/bodies/release.js";
import { type Subject, usePut, useTake, type Verified } from "../../core/bodies/verified.js";
import { BlockWalk } from "../../core/bodies/walk.js";
import { AfterLoop, Caller, Completed, type Context, Empty, EnterBody, Finalizer, First, Handler, LoopBody,
    LoopStep, Next, Paused, Possible, Replace, ResumeWaiting, type RouteId, Start,
    type StartId, Suspend, Value } from "../../core/bodies/ways.js";
import { Choose, Leave, Loop, Protect, Scope } from "../../core/operations/control.js";
import { type OperationId, OperationRow } from "../../core/operations/operation.js";
import { Write } from "../../core/operations/transfer.js";
import type { Block } from "../../core/storage/block.js";
import type { Place } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";

import { Occupants } from "./occupants.js";

function same(code: Verified, id: StartId, context: Context): boolean {
    const start = code.start(id);
    const wait = start.waiting;
    const close = start.closing;
    if (wait === null ? context.waiting !== null : context.waiting === null || !wait.same(context.waiting)) return false;
    return close === null ? context.closing === null : context.closing !== null && close.same(context.closing);
}

function rootOf(code: Verified, subject: Subject): SlotId | null {
    if (is<Id<Slot>>(subject)) return subject;
    return is<Id<Place>>(subject) ? wholeSlot(code.body, subject) : null;
}

// The queue holds starts with their pre-state, never checker flow points.
// Only a matched context can resume a waiting route or enter a handler.
class Replay {
    private readonly code: borrow<Verified, code>;
    private readonly duties: borrow<Uint32Vector, duties>;
    private children: PairIndex;
    private loops: Uint32Vector;
    private empty: Uint32Vector;
    private link: Uint32Vector;
    private seen: Uint32Vector;
    private memo: PairIndex;
    private routes: PairIndex;
    private states: Occupants;
    private queue: Uint32Vector;
    private before: Uint32Vector;
    private state: uint32;
    private valid: boolean;

    constructor(code: Verified, duties: Uint32Vector) {
        this.code = code;
        this.duties = duties;
        this.children = new PairIndex();
        this.loops = zeros(code.body.loopCount());
        this.empty = zeros(code.blockCount());
        this.link = zeros(code.startCount());
        this.seen = zeros(code.startCount());
        this.memo = new PairIndex();
        this.routes = new PairIndex();
        this.states = new Occupants(code);
        this.queue = new Uint32Vector(0xffff_ffff);
        this.before = new Uint32Vector(0xffff_ffff);
        this.state = 0;
        this.valid = true;
    }

    private prepare(this: mut<Replay>): void {
        let walk = new BlockWalk(this.code.body);
        let n: uint32 = 0;
        while (walk.more()) {
            const child = walk.next(this.code.body);
            if (child.owner !== 0) {
                const op = this.code.body.row(new Id<OperationRow>(child.owner - 1)).operation;
                if (is<Loop>(op)) this.loops.replace(op.mark.position, child.owner - 1);
                const arm: uint32 = child.first ? 0 : is<Protect>(op) && op.handler !== null && child.last && op.finalizer !== null ? 2 : 1;
                this.children.insert(child.owner - 1, arm, n);
            }
            n += 1;
        }
        for (let i: uint32 = 0; i < this.code.startCount(); i += 1) {
            const site = this.code.start(new Id<Start>(i)).site;
            if (!is<Empty>(site)) continue;
            this.link.replace(i, this.empty.at(site.block.position));
            this.empty.replace(site.block.position, i + 1);
        }
        this.state = this.states.initial(this.code, this.duties);
    }

    private change(this: mut<Replay>, slot: SlotId | null, filled: boolean, cut: uint32, conditional: boolean): void {
        if (slot === null || this.duties.at(slot.position) === 0) return;
        const before = this.state;
        this.state = this.states.change(before, slot.position, filled, cut, conditional);
    }

    private enqueue(this: mut<Replay>, id: StartId): void {
        if (!is<Possible>(this.code.answer(id))) return;
        const old = this.seen.at(id.position);
        let next = this.state;
        if (old !== 0) {
            next = this.states.join(old - 1, next);
            if (old === next + 1) return;
        }
        this.seen.replace(id.position, next + 1);
        this.queue.append(id.position);
        this.before.append(next);
    }

    private enter(this: mut<Replay>, block: uint32 | null, context: Context): void {
        let index = block;
        while (index !== null) {
            const row = this.code.block(new Id<Block>(index));
            if (row.count === 0) {
                let at = this.empty.at(index);
                while (at !== 0) {
                    const start = new Id<Start>(at - 1);
                    at = this.link.at(at - 1);
                    if (same(this.code, start, context)) this.enqueue(start);
                }
                return;
            }
            const id = this.code.body.operation(row, 0);
            const op = this.code.body.row(id).operation;
            if (!is<Loop | Scope | Protect>(op)) {
                this.dispatch(id, false, context);
                return;
            }
            index = this.children.lookup(id.position, 0);
        }
        this.valid = false;
    }

    private dispatch(this: mut<Replay>, id: OperationId, completed: boolean, context: Context): void {
        const op = this.code.body.row(id).operation;
        if (!completed && is<Loop | Scope | Protect>(op)) {
            const first = this.children.lookup(id.position, 0);
            this.enter(first, context);
            return;
        }
        const rows = this.code.starts(id);
        for (let i: uint32 = 0; i < rows.count; i += 1) {
            const start = this.code.at(rows, i);
            if (!same(this.code, start, context)) continue;
            const site = this.code.start(start).site;
            if (is<Edge>(site) && site.way.same(wayCompleted)) {
                if (!completed && is<Choose | Write>(op)) continue;
            } else if (completed || is<Suspend>(site)) continue;
            this.enqueue(start);
        }
    }

    private uses(this: mut<Replay>, start: StartId, id: OperationId, success: boolean, input: boolean): void {
        const op = this.code.body.row(id).operation;
        const rows = this.code.uses(id);
        for (let i: uint32 = 0; i < rows.count; i += 1) {
            const use = this.code.use(this.code.at(rows, i));
            const slot = rootOf(this.code, use.subject);
            if (use.action.same(useTake) && input && !is<Leave>(op)) this.change(slot, false, start.position, false);
            if (use.action.same(usePut) && success && !is<Write>(op)) this.change(slot, true, start.position, false);
        }
    }

    private actions(this: mut<Replay>, first: ActionId | null): void {
        let id = first;
        let path = new Uint32Vector(0xffff_ffff);
        while (id !== null && this.valid) {
            const index = this.memo.count();
            const known = this.memo.insert(id.position, this.state, 0);
            if (known !== null) {
                if (known === 0) this.valid = false;
                else this.state = known - 1;
                break;
            }
            path.append(index);
            const action = this.code.action(id);
            const cut = this.code.startCount() + id.position;
            const work = action.work;
            if (is<RunEnd>(work)) {
                const step = this.code.release(work.step);
                const slot = wholeSlot(this.code.body, step.place);
                this.change(slot, false, cut, is<ByFlag>(step.when));
            } else if (is<Install>(work)) {
                const slot = wholeSlot(this.code.body, work.place);
                this.change(slot, true, cut, false);
            } else if (is<Lose>(work) && is<Value>(work.result)) this.change(work.result.slot, false, cut, false);
            else if (is<Select>(work)) {
                const before = this.state;
                this.actions(work.yes);
                const after = this.state;
                this.state = before;
                this.actions(work.no);
                const other = this.state;
                this.state = this.states.join(after, other);
            }
            const failure = action.failure;
            if (is<Possible>(failure)) {
                const saved = this.state;
                this.follow(failure.route);
                this.state = saved;
            }
            id = action.then;
        }
        while (path.count() !== 0) this.memo.replaceAt(path.pop(), this.state + 1);
    }

    private follow(this: mut<Replay>, route: RouteId): void {
        const index = this.routes.count();
        const known = this.routes.insert(route.position, this.state, 0);
        if (known !== null) {
            if (known === 0) this.valid = false;
            return;
        }
        this.arrive(route);
        this.routes.replaceAt(index, 1);
    }

    private arrive(this: mut<Replay>, route: RouteId): void {
        const row = this.code.route(route);
        this.actions(row.first);
        if (!this.valid) return;
        const to = row.to;
        const context = this.code.arrival(route);
        if (is<First>(to)) this.enter(to.block.position, context);
        else if (is<Next>(to)) this.dispatch(to.operation, false, context);
        else if (is<Completed>(to)) this.dispatch(to.operation, true, context);
        else if (is<ResumeWaiting>(to)) {
            const resume = this.code.waiting(to.waiting).resume;
            this.follow(resume);
        }
        else if (is<Handler>(to)) {
            const child = this.children.lookup(to.protect.position, 1);
            this.enter(child, context);
        }
        else if (is<Finalizer>(to)) {
            const id = this.code.waiting(to.waiting).protect;
            const op = this.code.body.row(id).operation;
            const arm: uint32 = is<Protect>(op) && op.handler !== null ? 2 : 1;
            const child = this.children.lookup(id.position, arm);
            this.enter(child, context);
        } else if (is<AfterLoop>(to)) {
            const id = new Id<OperationRow>(this.loops.at(to.loop.position));
            this.dispatch(id, true, context);
        } else if (is<LoopStep>(to) || is<LoopBody>(to)) {
            const loop = is<LoopStep>(to) ? to.loop : to.loop;
            const child = this.children.lookup(this.loops.at(loop.position), is<LoopStep>(to) ? 1 : 0);
            this.enter(child, context);
        } else if (!is<Paused>(to)) {
            if (is<Caller>(to) && is<Value>(to.result)) this.change(to.result.slot, false, 0, false);
            if (this.state !== 0) this.valid = false;
        }
    }

    run(this: mut<Replay>): boolean {
        this.prepare();
        for (let i: uint32 = 0; i < this.code.startCount(); i += 1) {
            const start = new Id<Start>(i);
            if (is<EnterBody>(this.code.start(start).site)) this.enqueue(start);
        }
        for (let i: uint32 = 0; this.valid && i < this.queue.count(); i += 1) {
            const id = new Id<Start>(this.queue.at(i));
            this.state = this.before.at(i);
            const site = this.code.start(id).site;
            if (is<Replace>(site)) this.uses(id, site.write, false, true);
            if (is<Edge>(site)) {
                const completed = site.way.same(wayCompleted);
                const op = this.code.body.row(site.operation).operation;
                const input = (!completed || !is<Write>(op)) && !site.way.same(wayClosed);
                this.uses(id, site.operation, completed, input);
            }
            const answer = this.code.answer(id);
            if (is<Possible>(answer)) this.follow(answer.route);
        }
        return this.valid && this.states.valid;
    }
}

export function replay(code: Verified, duties: Uint32Vector): boolean {
    let check = new Replay(code, duties);
    return check.run();
}
