import type { Body } from "../../core/bodies/body.js";
import { type Exit, Leave, ThrowExit } from "../../core/operations/control.js";
import { Edge, wayClosed, wayFailed, wayLeft } from "../../core/bodies/edge.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";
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

    whole(): boolean { return !this.failing && !this.edge.way.same(wayClosed); }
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

    constructor(guard: uint32, departing: Departing, recording: Recording, state: uint32) {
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

// Extract just the transfers which have reached this protected statement.
// Other transfers may cross it without entering its finalizer.
export function gather(all: mut<List<Wait>>, guard: uint32, start: uint32): List<Wait> {
    let later = createList<Wait>();
    while (rowCount(all) > start) appendRow(later, popRow(all));
    let result = createList<Wait>();
    while (rowCount(later) !== 0) {
        const wait = popRow(later);
        if (wait.guard === guard) appendRow(result, wait);
        else appendRow(all, wait);
    }
    return move(result);
}
