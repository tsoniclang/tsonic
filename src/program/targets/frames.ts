import { Circles } from "../../base/order/circles.js";
import { Graph } from "../../base/order/graph.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Widen } from "../../core/operations/build.js";
import { bodyOfTarget, Call } from "../../core/operations/call.js";
import { Fillers, wholeSlot } from "../../core/bodies/fillers.js";
import { InstanceKey } from "../../core/storage/key.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Taken } from "../../core/storage/place.js";
import type { LivePlace } from "../../core/bodies/release.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { Move, Write } from "../../core/operations/transfer.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { BodyList } from "../rows/body-list.js";
import type { Program } from "../rows/program.js";
import { Stays } from "./stays.js";

// The call that made what is in the slot, as long as only one operation fills each slot on the way. Null if it is not known.
export function makerOf(rows: BodyRows, fillers: Fillers, slot: SlotId): OperationId | null {
    let at = slot;
    for (let step: uint32 = 0; step < rows.slots.count(); step += 1) {
        const filler = fillers.source(at);
        if (filler === null) return null;
        const operation = rows.operations.at(filler).operation;
        if (is<Call>(operation)) return filler;
        let from: Taken | null = null;
        if (is<Write>(operation)) from = operation.value;
        else if (is<Widen>(operation)) from = operation.value;
        else if (is<Move>(operation)) from = wholeSlot(rows, operation.place);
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

// One for each slot that lives across a suspension.
function crossing(code: Verified): Uint32Vector {
    let marks = zeros(code.body.rows.slots.count());
    for (let position: uint32 = 0; position < code.facts.live.count(); position += 1) {
        const root = code.body.rows.places.at(code.facts.live.at(new Id<LivePlace>(position)).place).root;
        if (is<Id<Slot>>(root)) marks.replace(root.position, 1);
    }
    return move(marks);
}

// Whether each slot that has the value has it from this call only, and has nothing in it while the body waits for something else.
function placed(stays: Stays, fillers: Fillers, live: Uint32Vector, slot: SlotId, waits: boolean): boolean {
    const holders = stays.holders(slot);
    for (let position: uint32 = 0; position < holders.count(); position += 1) {
        const holder = holders.at(position);
        if (fillers.source(holder) === null || (waits && live.at(holder.position) !== 0)) return false;
    }
    return true;
}

// Marks the calls of a body whose callee can have its frame there. The operations of the body begin at `start`.
function place(program: Program, bodies: BodyList, code: Verified, start: uint32, inner: mut<Uint32Vector>): void {
    const rows: borrow<BodyRows> = code.body.rows;
    let calls = new Uint32Vector(0xffff_ffff);
    for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
        const id = new Id<OperationRow>(position);
        if (!code.facts.operations.at(id).reached) continue;
        const operation = rows.operations.at(id).operation;
        if (is<Call>(operation) && operation.result !== null && frameBody(program, bodies, operation) !== null) calls.append(position);
    }
    if (calls.count() === 0) return;
    const stays = new Stays(code.body);
    const fillers = new Fillers(rows);
    const live = crossing(code);
    for (let position: uint32 = 0; position < calls.count(); position += 1) {
        const id = new Id<OperationRow>(calls.at(position));
        const call = rows.operations.at(id).operation;
        if (!is<Call>(call) || call.result === null) continue;
        const callee = frameBody(program, bodies, call);
        if (callee === null || !stays.inside(id)) continue;
        // A task goes on while the caller waits for something else. A sequence runs only when it is asked.
        const waits = !bodies.form(program, callee).yields;
        if (placed(stays, fillers, live, call.result, waits)) inner.replace(start + id.position, callee + 1);
    }
}

// Which calls of an async function or a generator can have the frame of what they call in that of the caller.
export class Frames {
    // Where the operations of each body begin among those of all bodies.
    private readonly starts: Uint32Vector;
    // By operation: one more than the body whose frame can lie in the caller, or zero.
    private readonly inner: Uint32Vector;
    // From a body to those whose frames it would contain.
    private readonly circles: Circles;

    constructor(program: Program, bodies: BodyList) {
        let graph = new Graph(bodies.count);
        let starts = new Uint32Vector(bodies.count);
        let inner = new Uint32Vector(0xffff_ffff);
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const start = inner.count();
            starts.append(start);
            const code = bodies.code(program, body);
            inner.extend(start + code.body.rows.operations.count());
            place(program, bodies, code, start, inner);
            for (let position = start; position < inner.count(); position += 1) {
                const callee = inner.at(position);
                if (callee !== 0) graph.connect(body, callee - 1);
            }
        }
        this.circles = new Circles(graph);
        this.starts = move(starts);
        this.inner = move(inner);
    }

    // Whether the frame lies in that of the body with the call. A frame that contains itself has no size.
    inside(body: uint32, call: OperationId): boolean {
        const callee = this.inner.at(this.starts.at(body) + call.position);
        if (callee === 0) return false;
        const circle = this.circle(body);
        if (circle === null) return true;
        const inner = this.circle(callee - 1);
        return inner === null || inner !== circle;
    }

    // The group of bodies whose frames would contain each other, or null.
    circle(body: uint32): uint32 | null { return this.circles.of(body); }
}
