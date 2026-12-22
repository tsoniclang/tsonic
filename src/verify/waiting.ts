import { Uint32Vector } from "../base/uint32-vector.js";
import type { Edge } from "../core/edge.js";
import type { SlotId } from "../core/slot.js";
import type { Delta } from "../flow/deltas.js";
import { type borrow, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Recording } from "./recording.js";

// An edge at a protected region.
export class Departing implements ImplicitlyCopyable {
    // Null for the normal end of the body or of the handler.
    readonly edge: Edge | null;
    // Where the error or the result waits.
    readonly slot: SlotId | null;
    readonly failing: boolean;
    // For a finalizer. Otherwise it has come to the handler.
    readonly waits: boolean;

    constructor(edge: Edge | null, slot: SlotId | null, failing: boolean, waits: boolean) {
        this.edge = edge;
        this.slot = slot;
        this.failing = failing;
        this.waits = waits;
    }
}

export class Wait<K, V> {
    // The position of the frame whose finalizer it waits for.
    readonly guard: uint32;
    readonly departing: Departing;
    readonly recording: Recording;
    // It comes from a walk for the facts of a finalizer further inside, so it arrives nowhere.
    readonly shadow: boolean;
    readonly state: Delta<K, V>;

    constructor(guard: uint32, departing: Departing, recording: Recording, shadow: boolean, state: owned<Delta<K, V>>) {
        this.guard = guard;
        this.departing = departing;
        this.recording = recording;
        this.shadow = shadow;
        this.state = move(state);
    }

    joins(other: Wait<K, V>): boolean {
        return this.departing.failing === other.departing.failing && this.state.same(other.state);
    }
}

// Everything that waits for one finalizer. What waits with the same state is a group.
export class Waiting<K, V> {
    private waits: List<Wait<K, V>>;
    // The last member of each group, and one more than the member before each one.
    private lasts: Uint32Vector;
    private links: Uint32Vector;
    work: uint32;

    constructor() {
        this.waits = createList<Wait<K, V>>();
        this.lasts = new Uint32Vector(0xffff_ffff);
        this.links = new Uint32Vector(0xffff_ffff);
        this.work = 0;
    }

    groups(): uint32 { return this.lasts.count(); }
    // The members of a group go from the last one to the first one.
    last(group: uint32): uint32 { return this.lasts.at(group); }
    at(wait: uint32): borrow<Wait<K, V>, this> { return rowAt(this.waits, wait); }

    before(wait: uint32): uint32 | null {
        const link = this.links.at(wait);
        return link === 0 ? null : link - 1;
    }

    private groupOf(this: mut<Waiting<K, V>>, wait: Wait<K, V>): uint32 | null {
        for (let group: uint32 = 0; group < this.lasts.count(); group += 1) {
            this.work += 1 + wait.state.count();
            if (wait.joins(rowAt(this.waits, this.lasts.at(group)))) return group;
        }
        return null;
    }

    add(this: mut<Waiting<K, V>>, wait: owned<Wait<K, V>>): void {
        const position = rowCount(this.waits);
        const group = this.groupOf(wait);
        appendRow(this.waits, move(wait));
        this.links.append(group === null ? 0 : this.lasts.at(group) + 1);
        if (group === null) this.lasts.append(position);
        else this.lasts.replace(group, position);
    }
}

// Takes out what waits for this frame. It has come after `start`.
export function gather<K, V>(all: mut<List<Wait<K, V>>>, guard: uint32, start: uint32): Waiting<K, V> {
    let later = createList<Wait<K, V>>();
    while (rowCount(all) > start) appendRow(later, popRow(all));
    let result = new Waiting<K, V>();
    while (rowCount(later) !== 0) {
        const wait = popRow(later);
        if (wait.guard === guard) result.add(move(wait));
        else appendRow(all, move(wait));
    }
    return move(result);
}
