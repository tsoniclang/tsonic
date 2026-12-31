import { roleTaskBackground } from "../../../source/facts.js";
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import { Edge, wayCompleted, wayFailed } from "../../../core/bodies/edge.js";
import { filled, Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import {
    Completed,
    FirstStore,
    Install,
    Next,
    Possible,
    Replace,
    type RouteId,
    type StartId,
} from "../../../core/bodies/release.js";
import { type Use, usePut, useTake, type Verified } from "../../../core/bodies/verified.js";
import { suspends } from "../../../core/bodies/walk.js";
import { Widen } from "../../../core/operations/build.js";
import { bodyOfTarget, Call, externalOfTarget, type Target } from "../../../core/operations/call.js";
import { Await, Background, Leave, ReturnExit, Scope } from "../../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Move, Write } from "../../../core/operations/transfer.js";
import type { Place, PlaceRoot, Taken } from "../../../core/storage/place.js";
import { isResult, isTemporary, type Slot, type SlotId } from "../../../core/storage/slot.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    invalidRange,
    is,
    move,
    type mut,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import { kindTask } from "../../../types/domains/domains.js";
import type { BodyList } from "../../rows/body-list.js";
import { StartChanges } from "../../rows/outline.js";
import type { Program } from "../../rows/program.js";
import type { Body } from "../../../core/bodies/body.js";
import type { InstanceKey } from "../../../core/storage/key.js";

// The call that made what is in the slot, as long as only one operation fills each slot on the way. Null if it is not known.
export function makerOf(body: Body, fillers: Fillers, slot: SlotId): OperationId | null {
    let at = slot;
    for (let step: uint32 = 0; step < body.slotCount(); step += 1) {
        const filler = fillers.source(at);
        if (filler === null) {
            return null;
        }
        const operation = body.row(filler).operation;
        if (is<Call>(operation)) {
            return filler;
        }
        let from: Taken | null = null;
        if (is<Write>(operation)) {
            from = operation.value;
        } else if (is<Widen>(operation)) {
            from = operation.value;
        } else if (is<Move>(operation)) {
            from = wholeSlot(body, operation.place);
        }
        if (!is<Id<Slot>>(from)) {
            return null;
        }
        at = from;
    }
    return null;
}

// The body that a call runs as a task or a sequence, or null.
export function frameBody(program: Program, bodies: BodyList, callTarget: Target): uint32 | null {
    const target = bodyOfTarget(callTarget);
    if (target === null) {
        return null;
    }
    const body = is<Id<InstanceKey>>(target) ? bodies.instance(target) : bodies.closure(target);
    const form = bodies.form(program, body);
    return form.waits || form.yields ? body : null;
}

// Part 24 §6. The outer await still follows the scheduling rules of the platform.
export class Immediate implements ImplicitlyCopyable {
    readonly call: OperationId;
    readonly callee: uint32;
    readonly requiresInlineResume: boolean;

    constructor(call: OperationId, callee: uint32, requiresInlineResume: boolean) {
        this.call = call;
        this.callee = callee;
        this.requiresInlineResume = requiresInlineResume;
    }
}

// One more than the sole taking operation. Check actions on the routes to
// the await separately. The closed edge of the await itself can end the task.
function takers(code: Verified): Uint32Vector {
    let takes = zeros(code.body.slotCount());
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const use = code.use(new Id<Use>(i));
        const site = use.site;
        if (!is<Id<OperationRow>>(site) || use.action.same(usePut)) {
            continue;
        }
        const subject = use.subject;
        if (!is<Id<Place> | Id<Slot>>(subject)) {
            continue;
        }
        const root: PlaceRoot = is<Id<Place>>(subject) ? code.body.place(subject).root : subject;
        if (!is<Id<Slot>>(root)) {
            continue;
        }
        if (use.action.same(useTake) && takes.at(root.position) === 0) {
            takes.replace(root.position, site.position + 1);
        } else {
            takes.replace(root.position, 0xffff_ffff);
        }
    }
    return move(takes);
}

// A named destination is storage even if a later await is its only use.
// Follow anonymous transfers to see who takes responsibility for the task.
function retained(program: Program, code: Verified, takes: Uint32Vector, result: SlotId): boolean {
    let slot = result;
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const target = code.body.slot(slot);
        if (isResult(target)) {
            return false;
        }
        if (!isTemporary(target)) {
            return true;
        }
        const next = takes.at(slot.position);
        if (next === 0 || next === 0xffff_ffff) {
            return true;
        }
        const instruction = code.body.row(new Id<OperationRow>(next - 1));
        const op = instruction.operation;
        if (is<Await | Background>(op) || (is<Leave>(op) && is<ReturnExit>(op.exit))) {
            return false;
        }
        if (is<Call>(op)) {
            const target = externalOfTarget(op.target);
            return target === null || !roleTaskBackground.same(program.external(target).rules.effects.runtime);
        }
        if (!is<Move | Write | Widen>(op)) {
            return true;
        }
        const filledSlot = filled(code.body, instruction.operation);
        if (filledSlot === null) {
            return true;
        }
        slot = filledSlot;
    }
    return true;
}

// Mark reached calls whose owned task can outlive immediate consumption.
// A body with no such call needs no marks.
export function retainedCalls(program: Program, code: Verified): Uint32Vector | null {
    let takes: Uint32Vector | null = null;
    let marks: Uint32Vector | null = null;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (!is<Call>(op)) {
            continue;
        }
        const result = op.result;
        if (result === null) {
            continue;
        }
        const slot = code.body.slot(result);
        if (!slot.content.owned() || !program.types.kind(slot.type).same(kindTask)) {
            continue;
        }
        if (takes === null) {
            takes = takers(code);
        }
        if (retained(program, code, takes, result)) {
            if (marks === null) {
                marks = zeros(code.body.operationCount());
            }
            marks.replace(id.position, 1);
        }
    }
    return move(marks);
}

class Consumption {
    private readonly code: borrow<Verified, code>;
    private readonly fillers: Fillers;
    private readonly changes: StartChanges;
    private readonly takes: Uint32Vector;

    constructor(code: Verified) {
        this.code = code;
        this.fillers = new Fillers(code.body);
        this.changes = new StartChanges(code);
        this.takes = takers(code);
    }

    // A first write installs the temporary and continues at that same write.
    private installs(start: StartId, route: RouteId, write: OperationId): boolean {
        if (!is<FirstStore>(this.code.replaced(start)) || this.changes.at(start)) {
            return false;
        }
        const row = this.code.route(route);
        const to = row.to;
        const first = row.first;
        if (!is<Completed>(to) || !to.operation.same(write) || first === null) {
            return false;
        }
        const action = this.code.action(first);
        const work = action.work;
        return (
            is<Install>(work) &&
            work.write.same(write) &&
            action.then === null &&
            action.changes.count === 0 &&
            !is<Possible>(action.failure)
        );
    }

    // All successful transfers must agree, even when different finalizer entries reach this operation.
    private successor(id: OperationId, call: boolean): Next | Completed | null {
        const starts = this.code.starts(id);
        let chosen: Next | Completed | null = null;
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const start = this.code.at(starts, i);
            const answer = this.code.answer(start);
            if (!is<Possible>(answer)) {
                continue;
            }
            const site = this.code.start(start).site;
            if (is<Replace>(site)) {
                if (!this.installs(start, answer.route, id)) {
                    return null;
                }
                continue;
            }
            if (!is<Edge>(site)) {
                return null;
            }
            // Failure to invoke the call creates no task.
            if (call && site.way.same(wayFailed)) {
                continue;
            }
            if (!site.way.same(wayCompleted) || !this.changes.quiet(this.code, start, answer.route)) {
                return null;
            }
            const to = this.code.route(answer.route).to;
            if (!is<Next | Completed>(to)) {
                return null;
            }
            if (is<Next>(chosen) && (!is<Next>(to) || !chosen.operation.same(to.operation))) {
                return null;
            }
            if (is<Completed>(chosen) && (!is<Completed>(to) || !chosen.operation.same(to.operation))) {
                return null;
            }
            chosen = to;
        }
        return chosen;
    }

    // An await takes its operand after that operand's evaluation scope has finished.
    private follows(id: OperationId, next: OperationId, call: boolean): boolean {
        let to = this.successor(id, call);
        while (is<Completed>(to)) {
            if (!is<Scope>(this.code.body.row(to.operation).operation)) {
                return false;
            }
            to = this.successor(to.operation, false);
        }
        return is<Next>(to) && to.operation.same(next);
    }

    call(wait: OperationId, operation: Await): OperationId | null {
        const task = operation.task;
        if (!is<Id<Slot>>(task)) {
            return null;
        }
        const made = makerOf(this.code.body, this.fillers, task);
        if (made === null) {
            return null;
        }
        let id = made;
        while (!id.same(wait)) {
            const op = this.code.body.row(id).operation;
            if (!id.same(made) && !is<Move | Write | Widen>(op)) {
                return null;
            }
            const slot = filled(this.code.body, op);
            if (slot === null || !isTemporary(this.code.body.slot(slot))) {
                return null;
            }
            const take = this.takes.at(slot.position);
            if (take === 0 || take === 0xffff_ffff) {
                return null;
            }
            const next = new Id<OperationRow>(take - 1);
            if (!this.follows(id, next, id.same(made))) {
                return null;
            }
            id = next;
        }
        return made;
    }
}

class Maker implements ImplicitlyCopyable {
    readonly call: OperationId;
    readonly callee: uint32;

    constructor(call: OperationId, callee: uint32) {
        this.call = call;
        this.callee = callee;
    }
}

const leaf: uint32 = 1;
const nested: uint32 = 2;

// Each proved callee discharges one obligation per immediate await of it.
// Other pauses have no edge to discharge them. A cycle cannot seed itself.
function completion(callers: Graph, pending: mut<Uint32Vector>): Uint32Vector {
    let proved = zeros(callers.count());
    let queue = new Uint32Vector(callers.count());
    for (let body: uint32 = 0; body < callers.count(); body += 1) {
        if (pending.at(body) !== 0) {
            continue;
        }
        proved.replace(body, leaf);
        queue.append(body);
    }
    while (queue.count() !== 0) {
        const callee = queue.pop();
        for (let edge = callers.first(callee); edge !== 0; edge = callers.next(edge)) {
            const body = callers.target(edge);
            const left = pending.at(body) - 1;
            pending.replace(body, left);
            if (left !== 0) {
                continue;
            }
            proved.replace(body, nested);
            queue.append(body);
        }
    }
    return move(proved);
}

export class ReadyTasks {
    private readonly counts: Uint32Vector;
    private readonly waits: PairIndex;
    private readonly makers: List<Maker>;
    private readonly proved: Uint32Vector;

    constructor(program: Program, bodies: BodyList) {
        let counts = new Uint32Vector(bodies.count);
        let waits = new PairIndex();
        let makers = createList<Maker>();
        let callers = new Graph(bodies.count);
        let pending = zeros(bodies.count);
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const code = bodies.code(program, body);
            // Range checks cover even unreachable operations. Only reached awaits can yield a proof.
            const allOperations = code.body.operationCount();
            counts.append(allOperations);
            if (!bodies.form(program, body).waits) {
                continue;
            }
            const uses = new Consumption(code);
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const op = code.body.row(id).operation;
                if (!suspends(op)) {
                    continue;
                }
                const count = pending.at(body);
                pending.replace(body, count + 1);
                if (!is<Await>(op)) {
                    continue;
                }
                const made = uses.call(id, op);
                if (made === null) {
                    continue;
                }
                const call = code.body.row(made).operation;
                if (!is<Call>(call)) {
                    continue;
                }
                const callee = frameBody(program, bodies, call.target);
                if (callee === null || bodies.form(program, callee).yields) {
                    continue;
                }
                callers.connect(callee, body);
                waits.insert(body, id.position, rowCount(makers));
                appendRow(makers, new Maker(made, callee));
            }
        }
        this.counts = move(counts);
        this.waits = move(waits);
        this.makers = move(makers);
        this.proved = completion(callers, pending);
    }

    completes(body: uint32): boolean {
        return this.proved.at(body) !== 0;
    }

    at(body: uint32, wait: OperationId): Immediate | null {
        if (wait.position >= this.counts.at(body)) {
            invalidRange("Operation outside its task body");
        }
        const found = this.waits.lookup(body, wait.position);
        if (found === null) {
            return null;
        }
        const maker = rowAt(this.makers, found);
        const proof = this.proved.at(maker.callee);
        return proof === 0 ? null : new Immediate(maker.call, maker.callee, proof === nested);
    }
}

export function ready(program: Program, bodies: BodyList): ReadyTasks {
    return new ReadyTasks(program, bodies);
}
