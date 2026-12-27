import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { type Exit, Leave, ThrowExit } from "../../core/operations/control.js";
import { Edge, wayClosed, wayFailed, wayLeft } from "../../core/bodies/edge.js";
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
    // The body cannot go on, so no handler gets the error. The arrival at a loop ends this.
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

    whole(): boolean { return !this.failing; }
    closed(): Passage { return new Passage(this.edge, this.exit, true, this.failedEnd); }
    released(): Passage { return new Passage(new Edge(this.edge.operation, wayFailed), null, this.closing, true); }
}

export function passage(body: Body, edge: Edge, closing: boolean): Passage {
    if (!edge.way.same(wayLeft)) return new Passage(edge, null, closing || edge.way.same(wayClosed), false);
    const operation = body.rows.operations.at(edge.operation).operation;
    if (!is<Leave>(operation)) throw new Error("Only a leave has this edge");
    return new Passage(edge, operation.exit, closing, false);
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
        if (caller === null) throw new Error("Finalizer without a caller");
        return caller;
    }
}

// All calls in one visit have the same local transfer and input facts.
// Every call edge keeps its own mate, even when a displaced frame no longer
// distinguishes the continuation reached on ordinary completion.
export class Callers {
    readonly continuation: uint32;
    private sources: Uint32Vector;

    constructor(continuation: uint32, caller: uint32) {
        this.continuation = continuation;
        this.sources = new Uint32Vector(0xffff_ffff);
        this.sources.append(caller);
    }

    add(this: mut<Callers>, caller: uint32): void { this.sources.append(caller); }
    count(): uint32 { return this.sources.count(); }
    at(i: uint32): uint32 { return this.sources.at(i); }
}

export class Arrival {
    readonly wait: Wait;
    callers: Callers;

    constructor(wait: Wait, continuation: uint32) {
        this.wait = wait;
        this.callers = new Callers(continuation, wait.caller());
    }
}

// The protected statement is still open. All its arrivals retain the same
// enclosing activation. A new transfer out of an inner finalizer has already
// accounted for the frame it displaced. Keep different incoming duties apart,
// but join their return edges at the one outward continuation of this transfer.
export function gather(all: mut<List<Wait>>, guard: uint32, start: uint32): List<Arrival> {
    let later = createList<Wait>();
    while (rowCount(all) > start) appendRow(later, popRow(all));
    let result = createList<Arrival>();
    let continuations = new PairIndex();
    let entries = new PairIndex();
    while (rowCount(later) !== 0) {
        const wait = popRow(later);
        if (wait.guard !== guard) {
            appendRow(all, wait);
            continue;
        }
        const caller = wait.caller();
        const continuation = continuations.insert(wait.local, 0, caller) ?? caller;
        const prior = entries.insert(wait.local, wait.state, rowCount(result));
        if (prior === null) appendRow(result, new Arrival(wait, continuation));
        else editRow(result, prior).callers.add(caller);
    }
    return move(result);
}
