import { Circles } from "../../../base/order/circles.js";
import { Graph } from "../../../base/order/graph.js";
import type { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { Body } from "../../../core/bodies/body.js";
import { Widen } from "../../../core/operations/build.js";
import { bodyOfTarget, Call } from "../../../core/operations/call.js";
import { Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import { ExternalKey, InstanceKey } from "../../../core/storage/key.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import type { Taken } from "../../../core/storage/place.js";
import { Edge, wayCompleted } from "../../../core/bodies/edge.js";
import { Empty, Possible, Start } from "../../../core/bodies/release.js";
import { suspends } from "../../../core/bodies/walk.js";
import { Advance, Await, Loop, Produce, Scope, Yield } from "../../../core/operations/control.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import { Move, Write } from "../../../core/operations/transfer.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { type borrow, invalidRange, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { kindSequence } from "../../../types/domains/domains.js";
import type { BodyList } from "../../rows/body-list.js";
import { StartChanges } from "../../rows/outline.js";
import type { Program } from "../../rows/program.js";
import { Stays } from "./stays.js";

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
export function frameBody(program: Program, bodies: BodyList, call: Call): uint32 | null {
    const target = bodyOfTarget(call.target);
    if (target === null) {
        return null;
    }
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
        if (live.count === 0) {
            continue;
        }
        const op = code.body.row(id).operation;
        const own = is<Await>(op) ? op.task : null;
        for (let i: uint32 = 0; i < live.count; i += 1) {
            const place = code.livePlace(code.at(live, i)).place;
            const root = code.body.place(place).root;
            if (!is<Id<Slot>>(root)) {
                continue;
            }
            if (is<Id<Slot>>(own) && own.same(root)) {
                continue;
            }
            marks.replace(root.position, 1);
        }
    }
    return move(marks);
}

// Whether each slot that has the value has it from this call only, and has nothing in it while the body waits for something else.
function placed(
    stays: Stays,
    fillers: Fillers,
    live: Uint32Vector | null,
    holders: IdList<Slot>,
    maker: OperationId,
): boolean {
    for (let position: uint32 = 0; position < holders.count(); position += 1) {
        const holder = holders.at(position);
        const source = makerOf(stays.body(), fillers, holder);
        if (source === null || !source.same(maker) || (live !== null && live.at(holder.position) !== 0)) {
            return false;
        }
    }
    return true;
}

// A yield in a running producer can deliver to a consumer. A wait always
// wins over a yield, including across a nested loop or finalizer.
const delivers: uint32 = 1;
const pauses: uint32 = 2;
function waitingRounds(code: Verified, stays: Stays, producer: boolean): Uint32Vector {
    let waits = zeros(code.body.operationCount());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const operation = code.body.row(id).operation;
        if (!suspends(operation)) {
            continue;
        }
        const demand = producer && is<Yield>(operation) ? delivers : pauses;
        let block = stays.outline.spot(id).block;
        while (block !== 0) {
            const owner = stays.outline.owner(block) - 1;
            if (waits.at(owner) >= demand) {
                break;
            }
            waits.replace(owner, demand);
            block = stays.outline.spot(new Id<OperationRow>(owner)).block;
        }
    }
    return move(waits);
}

// Only the paths to delivery and back to the request are elided. Work
// on exhaustion, failure and close keeps its original checked route.
function roundWork(code: Verified, stays: Stays): Uint32Vector {
    const changed = new StartChanges(code);
    let work = zeros(code.body.operationCount());
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const start = new Id<Start>(i);
        const answer = code.answer(start);
        if (!is<Possible>(answer)) {
            continue;
        }
        if (code.route(answer.route).first === null && !changed.at(start)) {
            continue;
        }
        const site = code.start(start).site;
        if (is<Edge>(site) && site.way.same(wayCompleted)) {
            work.replace(site.operation.position, 1);
        }
        if (is<Empty>(site) && site.block.position !== 0) {
            work.replace(stays.outline.owner(site.block.position) - 1, 1);
        }
    }
    return move(work);
}

// A bare request followed by a yield of the very slot it filled.
function forwarded(code: Verified, id: OperationId, work: Uint32Vector): OperationId | null {
    const body: borrow<Body> = code.body;
    const loop = body.row(id).operation;
    if (!is<Loop>(loop) || loop.body.count !== 1 || loop.step.count !== 0 || work.at(id.position) !== 0) {
        return null;
    }
    const scope = body.operation(loop.body, 0);
    const round = body.row(scope).operation;
    if (!is<Scope>(round) || round.body.count !== 2 || work.at(scope.position) !== 0) {
        return null;
    }
    const request = body.operation(round.body, 0);
    const offer = body.operation(round.body, 1);
    if (work.at(request.position) !== 0 || work.at(offer.position) !== 0 || !code.reached(offer)) {
        return null;
    }
    const advance = body.row(request).operation;
    const yieldItem = body.row(offer).operation;
    if (!is<Advance>(advance) || !is<Produce>(advance.item) || !is<Yield>(yieldItem)) {
        return null;
    }
    const value = yieldItem.value;
    return is<Id<Slot>>(value) && value.same(advance.item.value) ? offer : null;
}

class Placements {
    // One more than the contained body or the unique consumer loop. Zero means neither is known for that column.
    inner: Uint32Vector;
    loops: Uint32Vector;
    // Only eligible loops have a row. Zero is an ordinary round, one
    // requires a running producer, and a forwarded Yield is two plus its id.
    rounds: PairIndex;

    constructor() {
        this.inner = new Uint32Vector(0xffff_ffff);
        this.loops = new Uint32Vector(0xffff_ffff);
        this.rounds = new PairIndex();
    }

    walk(start: uint32, loop: OperationId, running: boolean): boolean {
        const round = this.rounds.lookup(start, loop.position);
        return round !== null && (round === 0 || running);
    }

    traversal(start: uint32, call: OperationId, running: boolean): OperationId | null {
        const position = this.loops.at(start + call.position);
        if (position === 0) {
            return null;
        }
        const loop = new Id<OperationRow>(position - 1);
        return this.walk(start, loop, running) ? loop : null;
    }

    // Count requests even if one of their rounds is ineligible. Two loops
    // on disjoint branches still leave the maker with no single traversal.
    traversals(
        this: mut<Placements>,
        code: Verified,
        stays: Stays,
        fillers: Fillers,
        start: uint32,
        producer: boolean,
    ): void {
        const waits = waitingRounds(code, stays, producer);
        const work = producer ? roundWork(code, stays) : null;
        let seen = zeros(code.body.operationCount());
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (!is<Loop>(code.body.row(id).operation)) {
                continue;
            }
            const request = code.request(id);
            if (request === null || !code.reached(request)) {
                continue;
            }
            const advance = code.body.row(request).operation;
            if (!is<Advance>(advance) || !is<Produce>(advance.item)) {
                continue;
            }
            if (advance.item.waits) {
                continue;
            }
            const demand = waits.at(id.position);
            if (demand === 0) {
                this.rounds.insert(start, id.position, 0);
            } else if (demand === delivers && work !== null) {
                const offer = forwarded(code, id, work);
                this.rounds.insert(start, id.position, offer === null ? 1 : 2 + offer.position);
            }
            const maker = makerOf(code.body, fillers, advance.source);
            if (maker === null) {
                continue;
            }
            const single = seen.at(maker.position) === 0;
            this.loops.replace(start + maker.position, single ? id.position + 1 : 0);
            seen.replace(maker.position, 1);
        }
    }
}

// Callers needs only the local holders of granted native traversals. Frames needs all
// the placements together for containment cycles. Both use the same grant below.
export function nativeWalks(program: Program, bodies: BodyList, body: uint32): Uint32Vector {
    let placements = new Placements();
    return place(program, bodies, body, placements, true);
}

function place(
    program: Program,
    bodies: BodyList,
    body: uint32,
    placements: mut<Placements>,
    nativeOnly: boolean,
): Uint32Vector {
    const code = bodies.code(program, body);
    let native = zeros(nativeOnly ? code.body.slotCount() : 0);
    const start = placements.inner.count();
    const allOperations = code.body.operationCount();
    placements.inner.extend(start + allOperations);
    placements.loops.extend(start + allOperations);
    const rows: borrow<Body> = code.body;
    let calls = new Uint32Vector(0xffff_ffff);
    let consumes = false;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const operation = rows.row(id).operation;
        if (is<Advance>(operation) && is<Produce>(operation.item) && !operation.item.waits) {
            consumes = true;
        }
        if (!is<Call>(operation) || operation.result === null) {
            continue;
        }
        if (nativeOnly && !is<Id<ExternalKey>>(operation.target)) {
            continue;
        }
        if (
            frameBody(program, bodies, operation) !== null ||
            program.types.kind(rows.slot(operation.result).type).same(kindSequence)
        ) {
            calls.append(id.position);
        }
    }
    if (calls.count() === 0 && (!consumes || nativeOnly)) {
        return move(native);
    }
    const stays = new Stays(code);
    const fillers = new Fillers(rows);
    // Count requests first, then keep only those whose maker and every holder qualify.
    if (consumes) {
        const form = bodies.form(program, body);
        placements.traversals(code, stays, fillers, start, form.yields && !form.waits);
    }
    const live = nativeOnly ? null : crossing(code);
    for (let position: uint32 = 0; position < calls.count(); position += 1) {
        const id = new Id<OperationRow>(calls.at(position));
        const call = rows.row(id).operation;
        if (!is<Call>(call) || call.result === null) {
            continue;
        }
        const callee = frameBody(program, bodies, call);
        const result = rows.slot(call.result);
        const external =
            is<Id<ExternalKey>>(call.target) &&
            result.content.owned() &&
            program.types.kind(result.type).same(kindSequence);
        const task = callee !== null && !bodies.form(program, callee).yields;
        const holders = stays.holders(call.result);
        if (
            (callee === null && !external) ||
            !stays.inside(program, id) ||
            !placed(stays, fillers, task ? live : null, holders, id)
        ) {
            placements.loops.replace(start + id.position, 0);
            continue;
        }
        if (callee !== null) {
            placements.inner.replace(start + id.position, callee + 1);
        }
        if (external && nativeOnly && placements.traversal(start, id, false) !== null) {
            for (let i: uint32 = 0; i < holders.count(); i += 1) {
                native.replace(holders.at(i).position, 1);
            }
        }
    }
    return move(native);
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
            place(program, bodies, body, placements, false);
            for (let position = start; position < placements.inner.count(); position += 1) {
                const callee = placements.inner.at(position);
                if (callee !== 0) {
                    graph.connect(body, callee - 1);
                }
            }
        }
        this.circles = new Circles(graph);
        this.starts = move(starts);
        this.placements = move(placements);
    }

    private offset(body: uint32, operation: OperationId): uint32 {
        const first = this.starts.at(body);
        const after = body + 1 === this.starts.count() ? this.placements.inner.count() : this.starts.at(body + 1);
        if (operation.position >= after - first) {
            invalidRange("Operation outside its frame body");
        }
        return first;
    }

    // Whether the frame lies in that of the body with the call. A frame that contains itself has no size.
    inside(body: uint32, call: OperationId): boolean {
        const callee = this.placements.inner.at(this.offset(body, call) + call.position);
        if (callee === 0) {
            return false;
        }
        const circle = this.circle(body);
        if (circle === null) {
            return true;
        }
        const inner = this.circle(callee - 1);
        return inner === null || inner !== circle;
    }

    // The target knows whether this enclosing producer is running with a
    // consumer. A handle already started by requests still uses requests.
    walk(body: uint32, loop: OperationId, running: boolean): boolean {
        return this.placements.walk(this.offset(body, loop), loop, running);
    }

    relay(body: uint32, loop: OperationId): OperationId | null {
        const round = this.placements.rounds.lookup(this.offset(body, loop), loop.position);
        return round === null || round < 2 ? null : new Id<OperationRow>(round - 2);
    }

    // A running producer can call itself without placing a frame in itself.
    // Both forms need the same local maker and single request.
    traversal(body: uint32, call: OperationId, running: boolean): OperationId | null {
        const start = this.offset(body, call);
        // An external sequence has no program frame. Only local producers can form a frame cycle.
        if (!running && this.placements.inner.at(start + call.position) !== 0 && !this.inside(body, call)) {
            return null;
        }
        return this.placements.traversal(start, call, running);
    }

    // The group of bodies whose frames would contain each other, or null.
    circle(body: uint32): uint32 | null {
        return this.circles.of(body);
    }
}
