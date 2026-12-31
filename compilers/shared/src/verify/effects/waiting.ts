import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { BreakExit, ContinueExit, type Exit, Leave, ThrowExit } from "../../core/operations/control.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Edge, wayClosed, wayFailed, wayLeft } from "../../core/bodies/edge.js";
import { Breaking, Continuing, Raising, type Reason, Returning, Value, Void } from "../../core/bodies/ways.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowCount } from "../../platform/list.js";
import type { Recording } from "../state/recording.js";

// An edge on its way out.
export class Passage implements ImplicitlyCopyable {
    readonly edge: Edge;
    // How the source leaves. Null for an error, and if the body is closed.
    readonly exit: Exit | null;
    readonly failing: boolean;
    // Close bypasses outer handlers. Local jumps in a finalizer preserve the waiting close.
    readonly closing: boolean;
    // A failed end follows the operation but is not its direct error.
    readonly failedEnd: boolean;

    constructor(edge: Edge, exit: Exit | null, closing: boolean, failedEnd: boolean) {
        this.failedEnd = failedEnd;
        this.edge = edge;
        this.exit = exit;
        this.failing = failedEnd || edge.way.same(wayFailed) || is<ThrowExit>(exit);
        this.closing = closing;
    }

    whole(): boolean {
        return !this.failing;
    }
    closed(): Passage {
        return new Passage(this.edge, this.exit, true, this.failedEnd);
    }
    released(): Passage {
        return new Passage(new Edge(this.edge.operation, wayFailed), null, this.closing, true);
    }
}

function exitOf(body: Body, id: OperationId): Exit {
    const operation = body.row(id).operation;
    if (!is<Leave>(operation)) {
        throw new Error("Only a leave has this edge");
    }
    return operation.exit;
}

export function passage(body: Body, edge: Edge, closing: boolean): Passage {
    if (!edge.way.same(wayLeft)) {
        return new Passage(edge, null, closing || edge.way.same(wayClosed), false);
    }
    return new Passage(edge, exitOf(body, edge.operation), closing, false);
}

// The finalizer and the outgoing route describe the same written transfer.
export function leaveReason(body: Body, id: OperationId, error: SlotId | null): Reason {
    const exit = exitOf(body, id);
    if (is<BreakExit>(exit)) {
        return new Breaking(exit.loop);
    }
    if (is<ContinueExit>(exit)) {
        return new Continuing(exit.loop);
    }
    if (is<ThrowExit>(exit)) {
        if (error === null) {
            throw new Error("Waiting throw without failure");
        }
        return new Raising(error);
    }
    const value = exit.value;
    if (value === null) {
        return new Returning(new Void());
    }
    // Inferred result arms can still differ during the template walk.
    const result = body.slot(value);
    return new Returning(new Value(value, result.type, result.content));
}

// An edge at a protected region.
export class Departing implements ImplicitlyCopyable {
    // Null for the normal end of the body or of the handler.
    readonly edge: Edge | null;
    // Where the error or the result waits.
    readonly slot: SlotId | null;
    readonly failing: boolean;
    // The body is being closed.
    readonly closing: boolean;
    // For a finalizer. Otherwise it has come to the handler.
    readonly waits: boolean;

    constructor(edge: Edge | null, slot: SlotId | null, failing: boolean, closing: boolean, waits: boolean) {
        this.edge = edge;
        this.slot = slot;
        this.failing = failing;
        this.closing = closing;
        this.waits = waits;
    }
}

export class Wait implements ImplicitlyCopyable {
    // The position of the frame whose finalizer it waits for.
    readonly guard: uint32;
    readonly departing: Departing;
    readonly recording: Recording;
    readonly state: uint32;
    readonly local: uint32;

    constructor(guard: uint32, departing: Departing, recording: Recording, state: uint32, local: uint32) {
        this.local = local;
        this.guard = guard;
        this.departing = departing;
        this.recording = recording;
        this.state = state;
    }

    caller(): uint32 {
        const caller = this.recording.point;
        if (caller === null) {
            throw new Error("Finalizer without a caller");
        }
        return caller;
    }
}

// All calls in one visit have the same local transfer and input facts.
// Every call edge keeps its own mate, even when a displaced frame no longer
// distinguishes the continuation reached on ordinary completion.
export class Arrival {
    readonly wait: Wait;
    callers: Uint32Vector;

    constructor(wait: Wait) {
        this.wait = wait;
        this.callers = new Uint32Vector(0xffff_ffff);
        this.callers.append(wait.caller());
    }
}

// The protected statement is still open. All its arrivals retain the same
// enclosing activation. A new transfer out of an inner finalizer has already
// accounted for the frame it displaced. Keep different incoming duties apart,
// but join their return edges at the one outward continuation of this transfer.
export function gather(all: mut<List<Wait>>, guard: uint32, start: uint32): List<Arrival> {
    let later = createList<Wait>();
    while (rowCount(all) > start) {
        appendRow(later, popRow(all));
    }
    let result = createList<Arrival>();
    let entries = new PairIndex();
    while (rowCount(later) !== 0) {
        const wait = popRow(later);
        if (wait.guard !== guard) {
            appendRow(all, wait);
            continue;
        }
        const caller = wait.caller();
        const prior = entries.insert(wait.local, wait.state, rowCount(result));
        if (prior === null) {
            appendRow(result, new Arrival(wait));
        } else {
            editRow(result, prior).callers.append(caller);
        }
    }
    return move(result);
}
