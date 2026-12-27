import { Circles } from "../../../base/order/circles.js";
import { Graph } from "../../../base/order/graph.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { Body } from "../../../core/bodies/body.js";
import { Widen } from "../../../core/operations/build.js";
import { bodyOfTarget, Call } from "../../../core/operations/call.js";
import { Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import { InstanceKey } from "../../../core/storage/key.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import type { Taken } from "../../../core/storage/place.js";
import { suspends } from "../../../core/bodies/walk.js";
import { Advance, Await, Loop, Produce } from "../../../core/operations/control.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import { Move, Write } from "../../../core/operations/transfer.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { type borrow, invalidRange, is, move, type mut, type uint32 } from "../../../platform/core.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import { Stays } from "./stays.js";

// The call that made what is in the slot, as long as only one operation fills each slot on the way. Null if it is not known.
export function makerOf(body: Body, fillers: Fillers, slot: SlotId): OperationId | null {
    let at = slot;
    for (let step: uint32 = 0; step < body.slotCount(); step += 1) {
        const filler = fillers.source(at);
        if (filler === null) return null;
        const operation = body.row(filler).operation;
        if (is<Call>(operation)) return filler;
        let from: Taken | null = null;
        if (is<Write>(operation)) from = operation.value;
        else if (is<Widen>(operation)) from = operation.value;
        else if (is<Move>(operation)) from = wholeSlot(body, operation.place);
        if (!is<Id<Slot>>(from)) return null;
        at = from;
    }
    return null;
}

// The body that a call runs as a task or a sequence, or null.
export function frameBody(program: Program, bodies: BodyList, call: Call): uint32 | null {
    const target = bodyOfTarget(call.target);
    if (target === null) return null;
    const body = is<Id<InstanceKey>>(target) ? bodies.instance(target) : bodies.closure(target);
    const form = bodies.form(program, body);
    return form.waits || form.yields ? body : null;
}

// A wait owns its own task. Other tasks sharing this activation must
// be able to run while it waits. The union is queried per pause.
function crossing(code: Verified): Uint32Vector {
    let marks = zeros(code.body.slotCount());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const live = code.live(id);
        if (live.count === 0) continue;
        const op = code.body.row(id).operation;
        const own = is<Await>(op) ? op.task : null;
        for (let i: uint32 = 0; i < live.count; i += 1) {
            const place = code.livePlace(code.at(live, i)).place;
            const root = code.body.place(place).root;
            if (!is<Id<Slot>>(root)) continue;
            if (is<Id<Slot>>(own) && own.same(root)) continue;
            marks.replace(root.position, 1);
        }
    }
    return move(marks);
}

// Whether each slot that has the value has it from this call only, and has nothing in it while the body waits for something else.
function placed(stays: Stays, fillers: Fillers, live: Uint32Vector | null, slot: SlotId, maker: OperationId): boolean {
    const holders = stays.holders(slot);
    for (let position: uint32 = 0; position < holders.count(); position += 1) {
        const holder = holders.at(position);
        const source = makerOf(stays.body(), fillers, holder);
        if (source === null || !source.same(maker) || (live !== null && live.at(holder.position) !== 0)) return false;
    }
    return true;
}

// Mark each containing operation once, including across a nested loop or finalizer.
function waitingRounds(code: Verified, stays: Stays): Uint32Vector {
    let waits = zeros(code.body.operationCount());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (!suspends(code.body.row(id).operation)) continue;
        let block = stays.outline.spot(id).block;
        while (block !== 0) {
            const owner = stays.outline.owner(block) - 1;
            if (waits.at(owner) !== 0) break;
            waits.replace(owner, 1);
            block = stays.outline.spot(new Id<OperationRow>(owner)).block;
        }
    }
    return move(waits);
}

class Placements {
    // One more than the contained body or the unique consumer loop. Zero means neither is known for that column.
    inner: Uint32Vector;
    loops: Uint32Vector;

    constructor() {
        this.inner = new Uint32Vector(0xffff_ffff);
        this.loops = new Uint32Vector(0xffff_ffff);
    }

    // Count requests even if one of their rounds is ineligible. Two loops
    // on disjoint branches still leave the maker with no single traversal.
    traversals(this: mut<Placements>, code: Verified, stays: Stays, fillers: Fillers, start: uint32): void {
        const waits = waitingRounds(code, stays);
        let seen = zeros(code.body.operationCount());
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (!is<Loop>(code.body.row(id).operation)) continue;
            const request = code.request(id);
            if (request === null || !code.reached(request)) continue;
            const advance = code.body.row(request).operation;
            if (!is<Advance>(advance) || !is<Produce>(advance.item)) continue;
            const maker = makerOf(code.body, fillers, advance.source);
            if (maker === null || this.inner.at(start + maker.position) === 0) continue;
            const single = seen.at(maker.position) === 0 && waits.at(id.position) === 0;
            this.loops.replace(start + maker.position, single ? id.position + 1 : 0);
            seen.replace(maker.position, 1);
        }
    }
}

// Marks the calls of a body whose callee can have its frame there. The operations of the body begin at `start`.
function place(program: Program, bodies: BodyList, code: Verified, start: uint32, placements: mut<Placements>): void {
    const rows: borrow<Body> = code.body;
    let calls = new Uint32Vector(0xffff_ffff);
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const operation = rows.row(id).operation;
        if (is<Call>(operation) && operation.result !== null && frameBody(program, bodies, operation) !== null) calls.append(id.position);
    }
    if (calls.count() === 0) return;
    const stays = new Stays(code);
    const fillers = new Fillers(rows);
    const live = crossing(code);
    let produces = false;
    for (let position: uint32 = 0; position < calls.count(); position += 1) {
        const id = new Id<OperationRow>(calls.at(position));
        const call = rows.row(id).operation;
        if (!is<Call>(call) || call.result === null) continue;
        const callee = frameBody(program, bodies, call);
        if (callee === null || !stays.inside(program, id)) continue;
        // A task goes on while the caller waits for something else. A sequence runs only when it is asked.
        const form = bodies.form(program, callee);
        if (!placed(stays, fillers, form.yields ? null : live, call.result, id)) continue;
        placements.inner.replace(start + id.position, callee + 1);
        if (form.yields && !form.waits) produces = true;
    }
    if (produces) placements.traversals(code, stays, fillers, start);
}

// Which calls of an async function or a generator can have the frame of what they call in that of the caller.
export class Frames {
    // Where the operations of each body begin among those of all bodies.
    private readonly starts: Uint32Vector;
    private readonly placements: Placements;
    // From a body to those whose frames it would contain.
    private readonly circles: Circles;

    constructor(program: Program, bodies: BodyList) {
        let graph = new Graph(bodies.count);
        let starts = new Uint32Vector(bodies.count);
        let placements = new Placements();
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const start = placements.inner.count();
            starts.append(start);
            const code = bodies.code(program, body);
            const allOperations = code.body.operationCount();
            placements.inner.extend(start + allOperations);
            placements.loops.extend(start + allOperations);
            place(program, bodies, code, start, placements);
            for (let position = start; position < placements.inner.count(); position += 1) {
                const callee = placements.inner.at(position);
                if (callee !== 0) graph.connect(body, callee - 1);
            }
        }
        this.circles = new Circles(graph);
        this.starts = move(starts);
        this.placements = move(placements);
    }

    // Whether the frame lies in that of the body with the call. A frame that contains itself has no size.
    inside(body: uint32, call: OperationId): boolean {
        const first = this.starts.at(body);
        const after = body + 1 === this.starts.count() ? this.placements.inner.count() : this.starts.at(body + 1);
        if (call.position >= after - first) invalidRange("Operation outside its frame body");
        const callee = this.placements.inner.at(first + call.position);
        if (callee === 0) return false;
        const circle = this.circle(body);
        if (circle === null) return true;
        const inner = this.circle(callee - 1);
        return inner === null || inner !== circle;
    }

    traversal(body: uint32, call: OperationId): OperationId | null {
        if (!this.inside(body, call)) return null;
        const loop = this.placements.loops.at(this.starts.at(body) + call.position);
        return loop === 0 ? null : new Id<OperationRow>(loop - 1);
    }

    // The group of bodies whose frames would contain each other, or null.
    circle(body: uint32): uint32 | null { return this.circles.of(body); }
}
