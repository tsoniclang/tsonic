import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { type Exit, Leave, ThrowExit } from "../../core/operations/control.js";
import { Edge, wayClosed, wayFailed, wayLeft, wayReleased } from "../../core/bodies/edge.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import type { Delta } from "../../flow/deltas.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Recording } from "../state/recording.js";

// An edge on its way out.
export class Passage implements ImplicitlyCopyable {
    readonly edge: Edge;
    // How the source leaves. Null for an error, and if the body is closed.
    readonly exit: Exit | null;
    readonly failing: boolean;
    // The body cannot go on, so no handler gets the error. The arrival at a loop ends this.
    readonly closing: boolean;
    // It is both, because the finalizer that it leaves is walked for several edges at once. A handler gets the error of some.
    readonly shared: boolean;

    constructor(edge: Edge, exit: Exit | null, closing: boolean, shared: boolean) {
        this.shared = shared;
        this.edge = edge;
        this.exit = exit;
        this.failing = edge.way.same(wayFailed) || edge.way.same(wayReleased) || is<ThrowExit>(exit);
        this.closing = closing;
    }

    // Whether an error of a release makes another edge.
    whole(): boolean { return !this.failing && !this.edge.way.same(wayClosed); }

    // The same edge, out of a finalizer that runs because the body is closed. `others` is true if it can also run for another reason.
    closed(others: boolean): Passage { return new Passage(this.edge, this.exit, true, others && (!this.closing || this.shared)); }

    // A release that follows the edge has failed.
    released(): Passage { return new Passage(new Edge(this.edge.operation, wayReleased), null, this.closing, this.shared); }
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
    // It comes from a walk for the facts of a finalizer further inside, so it arrives nowhere.
    readonly shadow: boolean;
    // The position of its state in the frame.
    readonly state: uint32;

    constructor(guard: uint32, departing: Departing, recording: Recording, shadow: boolean, state: uint32) {
        this.guard = guard;
        this.departing = departing;
        this.recording = recording;
        this.shadow = shadow;
        this.state = state;
    }

    // Whether it can be in a group with the other one if their states are the same.
    like(other: Wait): boolean {
        return this.departing.failing === other.departing.failing && this.departing.closing === other.departing.closing;
    }
}

// Everything that waits for one finalizer. What waits with the same state is a group.
export class Waiting {
    private waits: List<Wait>;
    // The last member of each group, and one more than the member before each one.
    private lasts: Uint32Vector;
    private links: Uint32Vector;
    // The slots that the returns name, each once.
    results: IdList<Slot>;
    // The body is being closed on one of the edges.
    closing: boolean;
    // It is not being closed on one of them.
    going: boolean;
    work: uint32;

    constructor() {
        this.waits = createList<Wait>();
        this.lasts = new Uint32Vector(0xffff_ffff);
        this.links = new Uint32Vector(0xffff_ffff);
        this.results = new IdList<Slot>();
        this.closing = false;
        this.going = false;
        this.work = 0;
    }

    groups(): uint32 { return this.lasts.count(); }
    // The members of a group go from the last one to the first one.
    last(group: uint32): uint32 { return this.lasts.at(group); }
    at(wait: uint32): Wait { return rowAt(this.waits, wait); }

    before(wait: uint32): uint32 | null {
        const link = this.links.at(wait);
        return link === 0 ? null : link - 1;
    }

    private groupOf<K, V>(this: mut<Waiting>, wait: Wait, states: List<Delta<K, V>>): uint32 | null {
        for (let group: uint32 = 0; group < this.lasts.count(); group += 1) {
            const other = rowAt(this.waits, this.lasts.at(group));
            this.work += 1;
            if (!wait.like(other)) continue;
            if (wait.state === other.state) return group;
            this.work += rowAt(states, wait.state).count();
            if (rowAt(states, wait.state).same(rowAt(states, other.state))) return group;
        }
        return null;
    }

    private name(this: mut<Waiting>, slot: SlotId): void {
        for (let position: uint32 = 0; position < this.results.count(); position += 1) {
            if (this.results.at(position).same(slot)) return;
        }
        this.results.append(slot);
    }

    add<K, V>(this: mut<Waiting>, wait: Wait, states: List<Delta<K, V>>): void {
        const position = rowCount(this.waits);
        const group = this.groupOf(wait, states);
        if (wait.departing.closing) this.closing = true;
        else this.going = true;
        const slot = wait.departing.slot;
        if (slot !== null && !wait.departing.failing) this.name(slot);
        this.work += this.results.count();
        appendRow(this.waits, wait);
        this.links.append(group === null ? 0 : this.lasts.at(group) + 1);
        if (group === null) this.lasts.append(position);
        else this.lasts.replace(group, position);
    }
}

// Takes out what waits for this frame. It has come after `start`.
export function gather<K, V>(all: mut<List<Wait>>, states: List<Delta<K, V>>, guard: uint32, start: uint32): Waiting {
    let later = createList<Wait>();
    while (rowCount(all) > start) appendRow(later, popRow(all));
    let result = new Waiting();
    while (rowCount(later) !== 0) {
        const wait = popRow(later);
        if (wait.guard === guard) result.add(wait, states);
        else appendRow(all, wait);
    }
    return move(result);
}
