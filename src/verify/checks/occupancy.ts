import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Edge, wayClosed, wayCompleted, wayFailed } from "../../core/bodies/edge.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import { Action, type ActionId, ByFlag, FlagChange, Install, Lose, RunEnd, Select } from "../../core/bodies/release.js";
import { type Subject, usePut, useTake, type Verified } from "../../core/bodies/verified.js";
import { BlockWalk } from "../../core/bodies/walk.js";
import { AfterLoop, Caller, Completed, type Context, Empty, EnterBody, Finalizer, First, Handler, LoopBody,
    LoopStep, Next, Paused, Possible, Replace, ResumeWaiting, type RouteId, Returning, Shorten, Start,
    type StartId, Suspend, Value } from "../../core/bodies/ways.js";
import { Advance, Choose, Leave, Loop, Protect, Scope } from "../../core/operations/control.js";
import { type OperationId, OperationRow } from "../../core/operations/operation.js";
import { Write } from "../../core/operations/transfer.js";
import type { Block } from "../../core/storage/block.js";
import type { Place } from "../../core/storage/place.js";
import { CaptureSlot, InputSlot, Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";

// Canonical sparse sets of occupied slots. One edit changes at most 32
// links. Identical sets have the same root even after a loop or a jump.
class States {
    private pairs: PairIndex;
    readonly width: uint32;

    constructor(count: uint32) {
        this.pairs = new PairIndex();
        let width: uint32 = 1;
        while (width < count && width < 0x8000_0000) width *= 2;
        this.width = width;
    }

    has(root: uint32, slot: uint32): boolean {
        let at = root;
        let bit = this.width;
        while (at !== 0 && bit > 1) {
            bit /= 2;
            at = (slot & bit) === 0 ? this.pairs.leftAt(at - 1) : this.pairs.rightAt(at - 1);
        }
        return at !== 0;
    }

    set(this: mut<States>, root: uint32, width: uint32, slot: uint32, filled: boolean): uint32 {
        if (width === 1) return filled ? 1 : 0;
        let left: uint32 = root === 0 ? 0 : this.pairs.leftAt(root - 1);
        let right: uint32 = root === 0 ? 0 : this.pairs.rightAt(root - 1);
        const bit = width / 2;
        if ((slot & bit) === 0) left = this.set(left, bit, slot, filled);
        else right = this.set(right, bit, slot, filled);
        if (left === 0 && right === 0) return 0;
        const next = this.pairs.count() + 1;
        return this.pairs.insert(left, right, next) ?? next;
    }
}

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
    private empty: PairIndex;
    private seen: PairIndex;
    private bits: PairIndex;
    private changes: PairIndex;
    private states: States;
    private queue: Uint32Vector;
    private before: Uint32Vector;
    private state: uint32;
    private valid: boolean;

    constructor(code: Verified, duties: Uint32Vector) {
        this.code = code;
        this.duties = duties;
        this.children = new PairIndex();
        this.loops = zeros(code.body.loopCount());
        this.empty = new PairIndex();
        this.seen = new PairIndex();
        this.bits = new PairIndex();
        this.changes = new PairIndex();
        this.states = new States(code.body.slotCount());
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
            if (is<Empty>(site)) this.empty.insert(site.block.position, i, i);
        }
        for (let i: uint32 = 0; i < this.code.changeCount(); i += 1) {
            const row = this.code.change(new Id<FlagChange>(i));
            const at = row.at;
            const cut = is<Id<Action>>(at) ? this.code.startCount() + at.position : at.position;
            if (row.unless === null) this.changes.insert(cut, row.flag.position, row.value ? 1 : 0);
        }
        for (let i: uint32 = 0; i < this.code.actionCount(); i += 1) {
            const work = this.code.action(new Id<Action>(i)).work;
            if (!is<RunEnd>(work)) continue;
            const release = this.code.release(work.step);
            const slot = wholeSlot(this.code.body, release.place);
            if (slot === null || !is<ByFlag>(release.when)) continue;
            const bit = release.when.flag.position;
            const known = this.bits.insert(slot.position, 0, bit);
            if (known !== null && known !== bit) this.valid = false;
        }
    }

    private change(this: mut<Replay>, slot: SlotId | null, filled: boolean, cut: uint32, replace: boolean): void {
        if (slot === null || this.duties.at(slot.position) === 0) return;
        const bit = this.bits.lookup(slot.position, 0);
        if (bit !== null) {
            const expected: uint32 = filled ? 1 : 0;
            const assigned = this.changes.lookup(cut, bit);
            if (assigned === null || assigned !== expected) this.valid = false;
            return;
        }
        if (!replace && this.states.has(this.state, slot.position) === filled) this.valid = false;
        const width = this.states.width;
        this.state = this.states.set(this.state, width, slot.position, filled);
    }

    private enqueue(this: mut<Replay>, id: StartId): void {
        if (!is<Possible>(this.code.answer(id))) return;
        const old = this.seen.insert(id.position, 0, this.state);
        if (old !== null) {
            if (old !== this.state) this.valid = false;
            return;
        }
        this.queue.append(id.position);
        this.before.append(this.state);
    }

    private enter(this: mut<Replay>, block: uint32 | null, context: Context): void {
        let index = block;
        while (index !== null) {
            const row = this.code.block(new Id<Block>(index));
            if (row.count === 0) {
                for (let i: uint32 = 0; i < this.empty.count(); i += 1) {
                    if (this.empty.leftAt(i) !== index) continue;
                    const start = new Id<Start>(this.empty.valueAt(i));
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
        let count: uint32 = 0;
        while (id !== null && this.valid) {
            count += 1;
            if (count > this.code.actionCount()) { this.valid = false; return; }
            const action = this.code.action(id);
            const cut = this.code.startCount() + id.position;
            const work = action.work;
            if (is<RunEnd>(work)) {
                const place = this.code.release(work.step).place;
                const slot = wholeSlot(this.code.body, place);
                this.change(slot, false, cut, false);
            } else if (is<Install>(work)) {
                const slot = wholeSlot(this.code.body, work.place);
                this.change(slot, true, cut, true);
            } else if (is<Lose>(work) && is<Value>(work.result)) this.change(work.result.slot, false, cut, false);
            else if (is<Select>(work)) {
                const before = this.state;
                this.actions(work.yes);
                const after = this.state;
                this.state = before;
                this.actions(work.no);
                if (this.state !== after) this.valid = false;
            }
            const failure = action.failure;
            if (is<Possible>(failure)) {
                const saved = this.state;
                this.follow(failure.route);
                this.state = saved;
            }
            id = action.then;
        }
    }

    private follow(this: mut<Replay>, route: RouteId): void {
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
        for (let i: uint32 = 0; i < this.code.body.slotCount(); i += 1) {
            const slot = new Id<Slot>(i);
            const input = is<InputSlot | CaptureSlot>(this.code.body.slot(slot).role);
            if (this.duties.at(i) !== 0 && input && this.bits.lookup(i, 0) === null) {
                const width = this.states.width;
                this.state = this.states.set(this.state, width, i, true);
            }
        }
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
        return this.valid;
    }
}

export function replay(code: Verified, duties: Uint32Vector): boolean {
    let check = new Replay(code, duties);
    return check.run();
}
