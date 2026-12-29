import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import { Edge, wayCompleted, wayLeft } from "../../../core/bodies/edge.js";
import { Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import type { Child, Pause } from "../../../core/bodies/links.js";
import {
    Always,
    ByFlag,
    Caller,
    EndRemaining,
    Finalizer,
    Lose,
    Possible,
    Replace,
    ResumeWaiting,
    type Route,
    RunEnd,
    Shorten,
    type Start,
    type StartId,
    type WaitingId,
    Whole,
} from "../../../core/bodies/release.js";
import { Offer } from "../../../core/bodies/statements.js";
import { type Point, StatementRef } from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { ClosingBody, Raising, Returning, Value } from "../../../core/bodies/ways.js";
import { Call, externalOfTarget } from "../../../core/operations/call.js";
import { Await, Leave, ReturnExit, Yield } from "../../../core/operations/control.js";
import { Move, Write } from "../../../core/operations/transfer.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import { Error, is, move, type borrow, type uint32 } from "../../../platform/core.js";
import { rowAt } from "../../../platform/list.js";
import { kindTask } from "../../../types/domains/domains.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import { siteOf, type Program, type SourceSite } from "../../rows/program.js";
import type { TaskFields } from "../selection/task-fields.js";
import { TaskLoss } from "./bodies.js";
import type { Observations } from "./observations.js";

// A saved continuation exists even when every path through the finalizer
// replaces it. Only a possible ResumeWaiting makes that continuation usable.
function resumptions(code: Verified): Uint32Vector {
    let resumed = zeros(code.waitingCount());
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const answer = code.answer(new Id<Start>(i));
        if (!is<Possible>(answer)) {
            continue;
        }
        let to = code.route(answer.route).to;
        while (is<ResumeWaiting>(to)) {
            const waiting = to.waiting;
            if (resumed.at(waiting.position) !== 0) {
                break;
            }
            resumed.replace(waiting.position, 1);
            to = code.route(code.waiting(waiting).resume).to;
        }
    }
    return move(resumed);
}

// Propagate the slot that reaches the caller backwards over the possible
// continuations. A new return in a finalizer has its own starting route.
function returns(code: Verified): Uint32Vector {
    const resumed = resumptions(code);
    const count = code.routeCount();
    let delivered = zeros(count);
    let parents = new Graph(count);
    let pending = new Uint32Vector(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const to = code.route(new Id<Route>(i)).to;
        if (is<Caller>(to) && is<Value>(to.result)) {
            delivered.replace(i, to.result.slot.position + 1);
            pending.append(i);
        } else if (is<Finalizer>(to) && resumed.at(to.waiting.position) !== 0) {
            parents.connect(code.waiting(to.waiting).resume.position, i);
        } else if (is<ResumeWaiting>(to)) {
            parents.connect(code.waiting(to.waiting).resume.position, i);
        }
    }
    while (pending.count() !== 0) {
        const child = pending.pop();
        const result = delivered.at(child);
        for (let edge = parents.first(child); edge !== 0; edge = parents.next(edge)) {
            const parent = parents.target(edge);
            if (delivered.at(parent) === 0) {
                delivered.replace(parent, result);
                pending.append(parent);
            }
        }
    }
    return move(delivered);
}

export class Deliveries {
    private readonly delivered: Uint32Vector;
    private readonly owner: uint32;

    constructor(view: Observations) {
        this.owner = view.owner.serial;
        this.delivered = returns(view.code);
    }

    at(view: Observations, point: Point, start: StartId): TypeId | null {
        if (this.owner !== view.owner.serial) {
            throw new Error("Foreign delivery context");
        }
        const code: borrow<Verified> = view.code;
        const site = code.start(start).site;
        const answer = code.answer(start);
        if (!is<Possible>(answer) || !is<Edge>(site)) {
            return null;
        }
        const id = site.operation;
        const op = code.body.row(id).operation;
        if (!is<Leave | Call | Await | Yield>(op)) {
            return null;
        }
        const link = code.body.structure().link(id);
        if (link.position >= view.points.count(point) || !view.points.operation(point, link.position).same(id)) {
            throw new Error("Delivery linked to a different operation");
        }
        if (is<Leave>(op)) {
            const exit = op.exit;
            if (!site.way.same(wayLeft) || !is<ReturnExit>(exit)) {
                return null;
            }
            const slot = exit.value;
            return slot !== null && this.delivered.at(answer.route.position) === slot.position + 1
                ? code.body.slot(slot).type
                : null;
        }
        if (!site.way.same(wayCompleted)) {
            return null;
        }
        if (is<Call>(op)) {
            const result = op.result;
            if (result === null || externalOfTarget(view.selected.index.target(view.number, id, op)) === null) {
                return null;
            }
            const type = code.body.slot(result).type;
            return view.program.types.kind(type).same(kindTask) ? view.program.types.argument(type, 0) : null;
        }
        if (is<Await>(op)) {
            return op.result === null ? null : code.body.slot(op.result).type;
        }
        const value = op.value;
        if (is<Id<Slot>>(value)) {
            return code.body.slot(value).type;
        }
        // A literal yield may have no slot. Its closed child still has a type.
        const node = point.node;
        if (is<StatementRef>(node)) {
            const tree = code.body.structure();
            const row = rowAt(tree.statements, node.position);
            if (is<Offer<Child, Pause>>(row.kind) && !row.kind.delegated) {
                return rowAt(tree.expressions, row.kind.value.expression.position).type;
            }
        }
        throw new Error("Missing offered value");
    }
}

// Only a unique supplier identifies a creation site. Stop at an input,
// a choice or a store that might have been overwritten.
function creation(program: Program, code: Verified, slot: SlotId): SourceSite | null {
    const makers = new Fillers(code.body);
    let current = slot;
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const id = makers.source(current);
        if (id === null) {
            return null;
        }
        const row = code.body.row(id);
        const op = row.operation;
        if (is<Call>(op)) {
            return siteOf(program, row.origin);
        }
        if (is<Write>(op) && is<Id<Slot>>(op.value)) {
            current = op.value;
        } else if (is<Move>(op)) {
            const source = wholeSlot(code.body, op.place);
            if (source === null) {
                return null;
            }
            current = source;
        } else {
            return null;
        }
    }
    return null;
}

// A returning Leave keeps its own result occupied until delivery or displacement.
// Another return in the same finalizer can have a different guarded slot.
function pending(code: Verified, first: WaitingId | null, slot: SlotId): boolean {
    for (let id = first; id !== null; id = code.waiting(id).parent) {
        const reason = code.waiting(id).reason;
        if (!is<Returning>(reason)) {
            continue;
        }
        const result = reason.result;
        if (is<Value>(result) && result.mode.owned() && result.slot.same(slot)) {
            return true;
        }
    }
    return false;
}

export function taskLoss(view: Observations, fields: TaskFields): TaskLoss | null {
    const program: borrow<Program> = view.program;
    const code: borrow<Verified> = view.code;
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const start = code.start(id);
        const answer = code.answer(id);
        if (start.closing !== null || !is<Possible>(answer)) {
            continue;
        }
        const site = start.site;
        const op = is<Edge>(site)
            ? site.operation
            : is<Replace>(site)
              ? site.write
              : is<Shorten>(site)
                ? site.call
                : null;
        if (op === null) {
            continue;
        }
        const route = code.route(answer.route);
        if (is<Raising | ClosingBody>(route.reason)) {
            continue;
        }
        for (let action = route.first; action !== null; action = code.action(action).then) {
            const work = code.action(action).work;
            let type: TypeId | null = null;
            let slot: SlotId | null = null;
            if (is<RunEnd>(work)) {
                const release = code.release(work.step);
                slot = wholeSlot(code.body, release.place);
                if (
                    is<Always>(release.when) ||
                    (is<ByFlag>(release.when) && slot !== null && pending(code, start.waiting, slot))
                ) {
                    type = release.type;
                }
            } else if (is<EndRemaining>(work)) {
                const parts = code.remaining(work.parts);
                if (is<Whole>(parts.live)) {
                    slot = parts.source;
                    type = code.body.slot(parts.source).type;
                }
            } else if (is<Lose>(work) && is<Value>(work.result) && work.result.mode.owned()) {
                type = work.result.type;
                slot = work.result.slot;
            }
            if (type === null) {
                continue;
            }
            const field = fields.field(type);
            if (field === null && !program.types.kind(type).same(kindTask)) {
                continue;
            }
            const where = siteOf(program, code.body.row(op).origin);
            let related: SourceSite | null = null;
            if (field !== null) {
                const item = program.field(field);
                const origin = item.origin;
                if (origin !== null) {
                    related = siteOf(program, origin);
                }
                return new TaskLoss(where, item.name, related);
            }
            if (slot !== null) {
                related = creation(program, code, slot);
            }
            return new TaskLoss(where, null, related);
        }
    }
    return null;
}
