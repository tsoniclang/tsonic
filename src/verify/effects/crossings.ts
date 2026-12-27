import type { Id } from "../../base/identity/id.js";
import type { Entry } from "../state/entries.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { type mut, type uint32 } from "../../platform/core.js";

// The loans inside of an owned input that some slot holds when the body is suspended. Whether the slot is needed after
// that is known only later.
export class Crossings {
    private slots: IdList<Slot>;
    private cuts: IdList<OperationRow>;
    private inputs: Uint32Vector;
    private points: Uint32Vector;
    private entries: IdList<Entry>;
    private grants: PairIndex;
    private visits: PairIndex;
    // Each slot with a suspension once, and each of these pairs with an input.
    private pairs: PairIndex;
    private known: PairIndex;

    constructor() {
        this.slots = new IdList<Slot>();
        this.cuts = new IdList<OperationRow>();
        this.inputs = new Uint32Vector(0xffff_ffff);
        this.points = new Uint32Vector(0xffff_ffff);
        this.entries = new IdList<Entry>();
        this.grants = new PairIndex();
        this.visits = new PairIndex();
        this.pairs = new PairIndex();
        this.known = new PairIndex();
    }

    add(this: mut<Crossings>, slot: SlotId, cut: OperationId, input: uint32, point: uint32, entry: Id<Entry>): void {
        const next = this.inputs.count();
        const pair = this.pairs.insert(slot.position, cut.position, next) ?? next;
        const grant = this.grants.insert(input, entry.position, next) ?? next;
        const visit = this.visits.insert(pair, point, next) ?? next;
        if (this.known.insert(visit, grant, 0) !== null) return;
        this.entries.append(entry);
        this.points.append(point);
        this.slots.append(slot);
        this.cuts.append(cut);
        this.inputs.append(input);
    }

    entry(row: uint32): Id<Entry> { return this.entries.at(row); }
    point(row: uint32): uint32 { return this.points.at(row); }
    count(): uint32 { return this.inputs.count(); }
    slot(row: uint32): SlotId { return this.slots.at(row); }
    cut(row: uint32): OperationId { return this.cuts.at(row); }
    input(row: uint32): uint32 { return this.inputs.at(row); }
}
