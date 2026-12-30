import { MachineTarget, ReplaceValue } from "../../core/operations/machine.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Edge, wayClosed, wayCompleted, wayNo, wayYes } from "../../core/bodies/edge.js";
import { Begin, Complete, Widen } from "../../core/operations/build.js";
import { type BodyForm, terminalForm } from "../../core/bodies/function.js";
import { Call, elementUse } from "../../core/operations/call.js";
import { returnedTo } from "../../core/bodies/inputs.js";
import {
    Action,
    type ActionId,
    Always,
    ByFlag,
    Install,
    Lose,
    RunEnd,
    Select,
    AfterLoop,
    Caller,
    Completed,
    Context,
    Empty,
    EnterBody,
    Finalizer,
    First,
    Handler,
    LoopBody,
    LoopStep,
    Next,
    Paused,
    Possible,
    Replace,
    ResumeWaiting,
    type RouteId,
    Start,
    Shorten,
    type StartId,
    Suspend,
    type Waiting,
} from "../../core/bodies/release.js";
import { type Subject, usePut, useRead, useTake, type Verified } from "../../core/bodies/verified.js";
import { BlockWalk } from "../../core/bodies/walk.js";
import { Value } from "../../core/bodies/ways.js";
import {
    Advance,
    Await,
    Choose,
    Leave,
    Loop,
    Protect,
    Scope,
    ThrowExit,
    Yield,
} from "../../core/operations/control.js";
import { type OperationId, OperationRow } from "../../core/operations/operation.js";
import { Move, Write } from "../../core/operations/transfer.js";
import type { Block } from "../../core/storage/block.js";
import { ArmStep, FieldStep, Place, type Taken } from "../../core/storage/place.js";
import { CaptureSlot, InputSlot, Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { type ConditionFacts, type Conditions } from "../places/conditions.js";
import { dutyNothing } from "../state/evidence.js";
import { settled } from "../state/state.js";
import {
    localDuty,
    marker,
    Occupants,
    plainReceiver,
    positionOf,
    receiverDuty,
    retainedDuty,
    Rounds,
    storageDuty,
} from "./occupants.js";

function same(code: Verified, id: StartId, context: Context): boolean {
    const start = code.start(id);
    const wait = start.waiting;
    const close = start.closing;
    if (wait === null ? context.waiting !== null : context.waiting === null || !wait.same(context.waiting)) {
        return false;
    }
    return close === null ? context.closing === null : context.closing !== null && close.same(context.closing);
}
function shortens(op: Call): boolean {
    const target = elementUse(op.target);
    return target !== null && target.use.releases;
}

function rootOf(code: Verified, subject: Subject): SlotId | null {
    if (is<Id<Slot>>(subject)) {
        return subject;
    }
    if (!is<Id<Place>>(subject)) {
        return null;
    }
    const place = code.body.place(subject);
    const root = place.root;
    if (!is<Id<Slot>>(root)) {
        return null;
    }
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        if (!is<ArmStep>(code.body.step(code.body.rows.pool.at(place.steps, i)))) {
            return null;
        }
    }
    return root;
}

// The queue holds starts with their pre-state, never checker flow points.
// Only a matched context can resume a waiting route or enter a handler.
class Replay {
    private readonly facts: borrow<ConditionFacts | null, facts>;
    private readonly conditions: borrow<Conditions | null, conditions>;
    private readonly waits: boolean;
    private readonly code: borrow<Verified, code>;
    private readonly duties: borrow<Uint32Vector, duties>;
    private children: PairIndex;
    private loops: Uint32Vector;
    private empty: Uint32Vector;
    private link: Uint32Vector;
    private seen: PairIndex;
    private links: PairIndex;
    private bound: PairIndex;
    private caller: uint32;
    private memo: PairIndex;
    private routes: PairIndex;
    private states: Occupants;
    private queue: Uint32Vector;
    private before: Uint32Vector;
    private state: uint32;
    private valid: boolean;

    constructor(
        code: Verified,
        duties: Uint32Vector,
        form: BodyForm,
        facts: ConditionFacts | null,
        conditions: Conditions | null,
    ) {
        this.facts = facts;
        this.conditions = conditions;
        this.waits = form.waits;
        this.code = code;
        this.duties = duties;
        this.children = new PairIndex();
        this.loops = zeros(code.body.loopCount());
        this.empty = zeros(code.blockCount());
        this.link = zeros(code.startCount());
        this.seen = new PairIndex();
        this.links = new PairIndex();
        this.bound = new PairIndex();
        this.caller = 0;
        this.memo = new PairIndex();
        this.routes = new PairIndex();
        this.states = new Occupants(code, duties.count(), form.receiver);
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
                if (is<Loop>(op)) {
                    this.loops.replace(op.mark.position, child.owner - 1);
                }
                this.children.insert(child.owner - 1, child.ordinal, n);
            }
            n += 1;
        }
        for (let i: uint32 = 0; i < this.code.startCount(); i += 1) {
            const site = this.code.start(new Id<Start>(i)).site;
            if (!is<Empty>(site)) {
                continue;
            }
            this.link.replace(i, this.empty.at(site.block.position));
            this.empty.replace(site.block.position, i + 1);
        }
        this.state = this.states.initial(this.code, this.duties);
    }
    private change(
        this: mut<Replay>,
        slot: SlotId | null,
        filled: boolean,
        cut: uint32 | null,
        conditional: boolean,
    ): void {
        if (slot === null) {
            return;
        }
        const before = this.state;
        if (this.duties.at(slot.position) === 0) {
            this.state = this.states.plain(before, slot.position, filled);
        } else {
            this.state = this.states.change(before, slot.position, filled, cut, conditional);
        }
    }

    private enqueue(this: mut<Replay>, id: StartId): void {
        if (!is<Possible>(this.code.answer(id))) {
            return;
        }
        const index = this.seen.count();
        const row = this.seen.insert(id.position, this.caller, index) ?? index;
        if (index === row) {
            this.before.append(0);
        }
        const old = this.before.at(row);
        let next = this.state;
        if (old !== 0) {
            next = this.states.join(old - 1, next);
            if (old === next + 1) {
                return;
            }
        }
        this.before.replace(row, next + 1);
        this.queue.append(row);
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
                    if (same(this.code, start, context)) {
                        this.enqueue(start);
                    }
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
            if (!same(this.code, start, context)) {
                continue;
            }
            const site = this.code.start(start).site;
            if (is<Edge>(site) && site.way.same(wayCompleted)) {
                if (!completed && (is<Choose | Write>(op) || (is<Call>(op) && shortens(op)))) {
                    continue;
                }
            } else if (completed) {
                continue;
            }
            this.enqueue(start);
        }
    }

    private narrow(this: mut<Replay>, slot: SlotId | null): void {
        if (slot === null || this.duties.at(slot.position) === 0) {
            return;
        }
        const state = this.state;
        this.state = this.states.narrow(state, slot.position);
    }
    private restrict(this: mut<Replay>, site: Edge): void {
        const facts: borrow<Conditions | null> = this.conditions;
        if (facts === null || (!site.way.same(wayYes) && !site.way.same(wayNo))) {
            return;
        }
        let next = facts.way(site.operation, site.way.same(wayYes)).first;
        while (next !== null) {
            const row = facts.at(next);
            if (settled(row.state)) {
                const slot = rootOf(this.code, row.place) ?? positionOf(this.code, row.place, this.states.receiver);
                // The test read its subject before cleanup. Its answer can survive that owner.
                if (
                    slot !== null &&
                    this.duties.at(slot.position) !== 0 &&
                    this.states.ready(this.state, slot.position)
                ) {
                    const state = this.state;
                    this.state = this.states.narrow(state, slot.position);
                }
            }
            next = row.rest;
        }
    }
    private quiet(value: Taken): boolean {
        return (
            !is<Id<Slot>>(value) ||
            this.duties.at(value.position) === 0 ||
            this.states.quiet(this.state, value.position)
        );
    }
    private install(this: mut<Replay>, work: Install, cut: uint32): void {
        const slot = positionOf(this.code, work.place, this.states.receiver);
        const value = work.value;
        const held = is<Id<Slot>>(value) && this.states.held(this.state, value.position);
        const quiet = held || this.quiet(value);
        if (held && is<Id<Slot>>(value)) {
            const before = this.state;
            this.state = this.states.hold(before, value.position, false);
        }
        this.change(slot, true, cut, false);
        if (quiet) {
            this.narrow(slot);
        }
    }

    // A projection observes the root even when only the projected value
    // moves. Storing a first field needs the object, not a prior field value.
    private ready(subject: Subject, put: boolean): boolean {
        if (is<Id<Slot>>(subject)) {
            return put || this.states.ready(this.state, subject.position);
        }
        if (!is<Id<Place>>(subject)) {
            return true;
        }
        const place = this.code.body.place(subject);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            return true;
        }
        if (place.steps.count === 0) {
            return put || this.states.ready(this.state, root.position);
        }
        const first = this.code.body.step(this.code.body.at(place.steps, 0));
        if (is<FieldStep>(first)) {
            const direct = put && place.steps.count === 1;
            if (direct && this.states.building(this.state, root.position)) {
                return true;
            }
            const receiver = this.states.receiver;
            if (!direct && receiver !== null && root.position === receiver) {
                const field = this.code.body.slotCount() + first.position;
                if (field >= this.duties.count() || !this.states.ready(this.state, field)) {
                    return false;
                }
            }
        }
        return this.states.ready(this.state, root.position);
    }

    private inputs(site: OperationId | ActionId, readsOnly: boolean): boolean {
        const rows = this.code.uses(site);
        for (let i: uint32 = 0; i < rows.count; i += 1) {
            const use = this.code.use(this.code.at(rows, i));
            if (readsOnly && !use.action.same(useRead)) {
                continue;
            }
            if (!this.ready(use.subject, use.action.same(usePut))) {
                return false;
            }
        }
        return true;
    }

    private uses(this: mut<Replay>, start: StartId, id: OperationId, success: boolean, input: boolean): void {
        const op = this.code.body.row(id).operation;
        // A temporary begins with fields alone. Complete publishes the owner.
        // A constructor keeps its receiver through the final Leave instead.
        const receiver = this.states.receiver;
        if (is<Begin>(op) && (receiver === null || op.result.position !== receiver)) {
            const before = this.state;
            if (success) {
                this.state = this.states.begin(before, op.result.position);
            }
            return;
        }
        if (is<Complete>(op) && success) {
            if (!this.states.building(this.state, op.object.position)) {
                this.valid = false;
            }
            this.change(op.object, true, start.position, false);
        }
        const source = is<Move>(op) ? rootOf(this.code, op.place) : null;
        const target = is<Call>(op) ? op.target : null;
        const replacement = is<MachineTarget>(target) ? target.operation : null;
        const view = is<ReplaceValue>(replacement) ? replacement.view : null;
        const facts: borrow<ConditionFacts | null> = this.facts;
        const former = view !== null && facts !== null && facts.duty(view).same(dutyNothing);
        const quiet = is<Widen>(op)
            ? this.quiet(op.value)
            : former || (source !== null && this.states.quiet(this.state, source.position));
        const back = success ? returnedTo(op) : null;
        const rows = this.code.uses(id);
        for (let i: uint32 = 0; i < rows.count; i += 1) {
            const use = this.code.use(this.code.at(rows, i));
            if (input && !this.ready(use.subject, use.action.same(usePut))) {
                this.valid = false;
                return;
            }
            const slot = rootOf(this.code, use.subject);
            if (use.action.same(useTake)) {
                if (!input && slot !== null && is<Advance | Await | Yield>(op)) {
                    this.states.drain(this.code, start.position, slot);
                }
                if (input && slot === null && is<Move>(op)) {
                    this.states.drain(this.code, start.position, op.place);
                }
            }
            if (use.action.same(useTake) && input && (!is<Leave>(op) || is<ThrowExit>(op.exit))) {
                const returned = back !== null && slot !== null && back.same(slot);
                const hold = is<Write>(op) && slot !== null && this.states.quiet(this.state, slot.position);
                this.change(slot, false, returned ? null : start.position, false);
                if (hold && slot !== null) {
                    const state = this.state;
                    this.state = this.states.hold(state, slot.position, true);
                }
            }
            if (use.action.same(usePut) && success && !is<Write>(op)) {
                this.change(slot, true, start.position, false);
                if (quiet) {
                    this.narrow(slot);
                }
            }
        }
    }

    private rounds(this: mut<Replay>, first: ActionId): ActionId | null {
        let plan = new Rounds();
        if (!plan.check(this.code, this.states, first)) {
            this.valid = false;
            return null;
        }
        for (let i: uint32 = 0; i < plan.fields.count(); i += 1) {
            this.change(new Id<Slot>(plan.fields.at(i)), false, null, true);
        }
        const caller = this.caller;
        const state = this.state;
        for (let i: uint32 = 0; i < plan.failures.count(); i += 1) {
            const next = plan.tails.at(i + 1);
            this.arrive(plan.failures.at(i), next === 0 ? null : new Id<Action>(next - 1));
            this.state = state;
            this.caller = caller;
        }
        const after = plan.tails.at(0);
        return after === 0 ? null : new Id<Action>(after - 1);
    }

    private end(this: mut<Replay>, id: ActionId, work: RunEnd, next: ActionId | null, cut: uint32): void {
        const step = this.code.release(work.step);
        const slot = positionOf(this.code, step.place, this.states.receiver);
        // Only a projected end can depend on evaluated indices.
        if (slot === null && !this.inputs(id, true)) {
            this.valid = false;
        }
        const after = next === null ? null : this.code.action(next).work;
        if (slot !== null && slot.position >= this.code.body.slotCount() && is<Install>(after)) {
            const field = positionOf(this.code, after.place, this.states.receiver);
            if (field === null || !slot.same(field) || !this.states.keeps(cut, slot.position)) {
                this.valid = false;
            }
            // Detachment consumes the old duty. A known field keeps its
            // presence and rank up to Install, including on the failure route.
            if (is<Always>(step.when)) {
                this.narrow(slot);
            } else {
                this.change(slot, false, null, true);
            }
            return;
        }
        this.change(slot, false, cut, is<ByFlag>(step.when));
    }

    private actions(this: mut<Replay>, first: ActionId | null): void {
        let id = first;
        let path = new Uint32Vector(0xffff_ffff);
        while (id !== null && this.valid) {
            const index = this.memo.count();
            const key = this.key();
            const known = this.memo.insert(id.position, key, 0);
            if (known !== null) {
                if (known === 0) {
                    this.valid = false;
                } else {
                    this.state = known - 1;
                }
                break;
            }
            path.append(index);
            const action = this.code.action(id);
            const cut = this.code.startCount() + id.position;
            const work = action.work;
            if (this.states.scan(this.code, work)) {
                id = this.rounds(id);
                continue;
            }
            if (is<RunEnd>(work)) {
                this.end(id, work, action.then, cut);
            } else if (is<Install>(work)) {
                this.install(work, cut);
            } else if (is<Lose>(work) && is<Value>(work.result)) {
                this.change(work.result.slot, false, cut, false);
            } else if (is<Select>(work)) {
                const before = this.state;
                const yes = this.states.branch(before, work.flag.position, true);
                const no = this.states.branch(before, work.flag.position, false);
                if (yes !== null) {
                    this.state = yes;
                    this.actions(work.yes);
                }
                const after = this.state;
                if (no !== null) {
                    this.state = no;
                    this.actions(work.no);
                    const other = this.state;
                    if (yes !== null) {
                        this.state = this.states.combine(after, other, this.duties);
                    }
                }
            }
            const failure = action.failure;
            if (is<Possible>(failure)) {
                const saved = this.state;
                this.follow(failure.route);
                this.state = saved;
            }
            id = action.then;
        }
        while (path.count() !== 0) {
            this.memo.replaceAt(path.pop(), this.state + 1);
        }
    }
    private key(this: mut<Replay>): uint32 {
        const fresh = this.bound.count();
        return this.bound.insert(this.caller, this.state, fresh) ?? fresh;
    }

    // A local waiting row can be shared by multiple enclosing returns.
    // Resolve a reference to an inherited activation at its actual entry.
    private bind(this: mut<Replay>, context: Context, push: boolean): Context {
        const waiting = context.waiting;
        const parent = push && waiting !== null ? this.code.waiting(waiting).parent : waiting;
        if (parent === null) {
            this.caller = 0;
        }
        while (this.caller !== 0 && parent !== null) {
            const actual = new Id<Waiting>(this.links.leftAt(this.caller - 1));
            if (this.code.waiting(actual).protect.same(this.code.waiting(parent).protect)) {
                break;
            }
            this.caller = this.links.rightAt(this.caller - 1);
        }
        if (parent !== null && this.caller === 0) {
            this.valid = false;
        }
        if (push && waiting !== null) {
            const index = this.links.count() + 1;
            this.caller = this.links.insert(waiting.position, this.caller, index) ?? index;
        }
        const current = this.caller === 0 ? null : new Id<Waiting>(this.links.leftAt(this.caller - 1));
        return new Context(current, context.closing);
    }

    private follow(this: mut<Replay>, route: RouteId): void {
        const index = this.routes.count();
        const key = this.key();
        const known = this.routes.insert(route.position, key, 0);
        if (known !== null) {
            if (known === 0) {
                this.valid = false;
            }
            return;
        }
        const saved = this.caller;
        const first = this.code.route(route).first;
        this.arrive(route, first);
        this.caller = saved;
        this.routes.replaceAt(index, 1);
    }
    private arrive(this: mut<Replay>, route: RouteId, first: ActionId | null): void {
        const row = this.code.route(route);
        this.actions(first);
        if (!this.valid) {
            return;
        }
        const to = row.to;
        const arrival = this.code.arrival(route);
        const context = this.bind(arrival, is<Finalizer>(to));
        if (is<First>(to)) {
            this.enter(to.block.position, context);
        } else if (is<Next>(to)) {
            this.dispatch(to.operation, false, context);
        } else if (is<Completed>(to)) {
            this.dispatch(to.operation, true, context);
        } else if (is<ResumeWaiting>(to)) {
            const resume = this.code.waiting(to.waiting).resume;
            this.follow(resume);
        } else if (is<Handler>(to)) {
            const op = this.code.body.row(to.protect).operation;
            if (!is<Protect>(op) || op.handler === null) {
                this.valid = false;
                return;
            }
            this.change(op.handler.error, true, null, false);
            const child = this.children.lookup(to.protect.position, 1);
            this.enter(child, context);
        } else if (is<Finalizer>(to)) {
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
        } else if (is<Paused>(to)) {
            const state = this.state;
            if (!this.states.saved(state, this.duties, this.code, this.code.frameRow(to.frame))) {
                this.valid = false;
            }
        } else {
            if (is<Caller>(to) && is<Value>(to.result)) {
                this.change(to.result.slot, false, null, false);
            }
            const state = this.state;
            if (!this.states.finished(state, this.duties)) {
                this.valid = false;
            }
        }
    }

    run(this: mut<Replay>): boolean {
        this.prepare();
        for (let i: uint32 = 0; i < this.code.startCount(); i += 1) {
            const start = new Id<Start>(i);
            if (is<EnterBody>(this.code.start(start).site)) {
                this.enqueue(start);
            }
        }
        for (let i: uint32 = 0; this.valid && i < this.queue.count(); i += 1) {
            const row = this.queue.at(i);
            const id = new Id<Start>(this.seen.leftAt(row));
            this.state = this.before.at(row) - 1;
            this.caller = this.seen.rightAt(row);
            const site = this.code.start(id).site;
            if (is<Suspend>(site) && !this.inputs(site.operation, false)) {
                return false;
            }
            if (is<Replace>(site)) {
                this.uses(id, site.write, false, true);
            }
            if (is<Shorten>(site)) {
                this.uses(id, site.call, false, true);
            }
            if (is<Edge>(site)) {
                this.restrict(site);
                const completed = site.way.same(wayCompleted);
                const op = this.code.body.row(site.operation).operation;
                const alreadyTaken = completed && (is<Write>(op) || (is<Call>(op) && shortens(op)));
                const handed = is<Yield>(op) && !this.waits;
                const input = !alreadyTaken && (handed || !site.way.same(wayClosed));
                this.uses(id, site.operation, completed, input);
            }
            this.states.finishStart(id.position);
            const answer = this.code.answer(id);
            if (is<Possible>(answer)) {
                this.follow(answer.route);
            }
        }
        return this.valid && this.states.valid;
    }
}

// The closed program supplies cleanup and field ownership. How an owner
// is held across calls and how fields are indexed belong to replay.
export class ReplayDuties {
    private readonly code: borrow<Verified, code>;
    private readonly form: BodyForm;
    private duties: Uint32Vector;

    constructor(code: Verified, form: BodyForm, fields: uint32) {
        this.code = code;
        this.form = form;
        this.duties = zeros(code.body.slotCount() + fields);
    }

    field(this: mut<ReplayDuties>, position: uint32, owned: boolean): void {
        this.duties.replace(this.code.body.slotCount() + position, owned ? localDuty : marker);
    }

    owner(this: mut<ReplayDuties>, id: SlotId, plain: boolean, consuming: boolean): void {
        const role = this.code.body.slot(id).role;
        const receiver = this.form.receiver;
        if (receiver !== null && receiver.same(id)) {
            this.duties.replace(id.position, plain ? plainReceiver : receiverDuty);
        } else {
            const terminal = this.form.same(terminalForm) && is<InputSlot>(role) && role.position === 0;
            this.duties.replace(
                id.position,
                terminal || (!consuming && is<CaptureSlot>(role)) ? retainedDuty : plain ? storageDuty : localDuty,
            );
        }
    }

    replay(facts: ConditionFacts | null, conditions: Conditions | null): boolean {
        let check = new Replay(this.code, this.duties, this.form, facts, conditions);
        return check.run();
    }
}
