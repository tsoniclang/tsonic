import { Circles } from "../../../base/order/circles.js";
import { Graph } from "../../../base/order/graph.js";
import type { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { Body } from "../../../core/bodies/body.js";
import { frameBody, makerOf } from "../selection/ready.js";
import { Call, type Target } from "../../../core/operations/call.js";
import { Call as InvocationNode, Wait } from "../../../core/bodies/expressions.js";
import type { Child, Pause } from "../../../core/bodies/links.js";
import { ExpressionRef } from "../../../core/bodies/structure.js";
import { appendRow, createList, type List, rowAt } from "../../../platform/list.js";
import { Fillers } from "../../../core/bodies/fillers.js";
import { ExternalKey } from "../../../core/storage/key.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { suspends } from "../../../core/bodies/walk.js";
import { Advance, Await, Loop, Produce, Yield } from "../../../core/operations/control.js";
import type { Slot } from "../../../core/storage/slot.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { type borrow, invalidRange, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { kindSequence } from "../../../types/domains/domains.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import { Stays } from "../selection/stays.js";

import { type Frame, frameError, frameExhausted, frameRequest } from "../../../core/bodies/release.js";
import { type Delivery, ErrorDelivery, ExhaustedDelivery, RequestDelivery, ValueDelivery } from "./events.js";

export function frameDeliveries(code: Verified, frame: Frame): List<Delivery> {
    let rows = createList<Delivery>();
    for (let i: uint32 = 0; i < frame.deliveries.count; i += 1) {
        const kind = code.delivery(code.at(frame.deliveries, i)).kind;
        if (kind.same(frameRequest)) {
            appendRow<Delivery>(rows, new RequestDelivery());
        } else if (kind.same(frameError)) {
            appendRow<Delivery>(rows, new ErrorDelivery());
        } else if (kind.same(frameExhausted)) {
            appendRow<Delivery>(rows, new ExhaustedDelivery());
        } else {
            appendRow<Delivery>(rows, new ValueDelivery());
        }
    }
    return move(rows);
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

class Placements {
    // One more than the contained body or the unique consumer loop. Zero means neither is known for that column.
    inner: Uint32Vector;
    loops: Uint32Vector;
    // A round can run in either form or only in a running producer.
    private rounds: PairIndex;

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
            if (demand !== pauses) {
                this.rounds.insert(start, id.position, demand);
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
            frameBody(program, bodies, operation.target) !== null ||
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
        const callee = frameBody(program, bodies, call.target);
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

// A direct wait embeds the callee even when no holder qualifies for local storage.
// Only the task child counts. A call in an argument or in a different arm does not.
function directWaits(program: Program, bodies: BodyList, body: uint32, graph: mut<Graph>): void {
    if (!bodies.form(program, body).waits) {
        return;
    }
    const code = bodies.code(program, body);
    const tree = code.body.structure();
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (!is<Await>(code.body.row(id).operation)) {
            continue;
        }
        const node = tree.link(id).point.node;
        if (!is<ExpressionRef>(node)) {
            continue;
        }
        const wait = rowAt(tree.expressions, node.position);
        if (!is<Wait<Child, Pause>>(wait.kind)) {
            continue;
        }
        const task = rowAt(tree.expressions, wait.kind.task.expression.position);
        if (!is<InvocationNode<Child, Target>>(task.kind)) {
            continue;
        }
        const callee = frameBody(program, bodies, task.kind.target);
        if (callee !== null && !bodies.form(program, callee).yields) {
            graph.connect(body, callee);
        }
    }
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
            directWaits(program, bodies, body, graph);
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
