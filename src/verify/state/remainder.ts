import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Facts } from "../../flow/facts.js";
import { empty, type State } from "./state.js";
import { IdList } from "../../base/identity/list.js";
import { Error, type ImplicitlyCopyable, type mut, move, type uint32 } from "../../platform/core.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { type Duty, dutyFinish, dutyNothing, dutyPlain, dutyRelease, type Evidence } from "./evidence.js";

// The types of what can be there if the value is released. A value that somebody has to finish has no release, so of a union with
// such an arm the other arms are left.
export function remainder(evidence: Evidence, type: TypeId): IdList<TypeRow> {
    let result = new IdList<TypeRow>();
    const count: uint32 = evidence.duty(type).same(dutyFinish) ? evidence.armCount(type) : 0;
    if (count === 0) result.append(type);
    for (let next: uint32 = 0; next < count; next += 1) {
        const arm = evidence.arm(type, next);
        if (!evidence.duty(arm).same(dutyFinish)) result.append(arm);
    }
    return move(result);
}

// What such a value needs. A type without another arm has none.
export function leniency(evidence: Evidence, type: TypeId): Duty {
    const duty = evidence.duty(type);
    if (!duty.same(dutyFinish)) return duty;
    let most = dutyNothing;
    const count = evidence.armCount(type);
    for (let next: uint32 = 0; next < count; next += 1) {
        const arm = evidence.duty(evidence.arm(type, next));
        if (arm.same(dutyRelease) || (arm.same(dutyPlain) && most.same(dutyNothing))) most = arm;
    }
    return most;
}

// A field number and a symbolic range bound occupy separate namespaces.
// An end detaches the part before calling user code. A failed call therefore
// continues with the identical remainder as a successful one.
export class Part implements ImplicitlyCopyable {
    constructor() {}
}

export class Remaining {
    private fields: PairIndex;
    private ranges: PairIndex;
    private detached: Facts<Part, State>;

    constructor() {
        this.fields = new PairIndex();
        this.ranges = new PairIndex();
        this.detached = new Facts<Part, State>();
    }

    field(this: mut<Remaining>, source: SlotId, field: uint32): Id<Part> {
        const next = this.fields.count() + this.ranges.count();
        return new Id<Part>(this.fields.insert(source.position, field, next) ?? next);
    }

    range(this: mut<Remaining>, source: SlotId, bound: OperationId): Id<Part> {
        const next = this.fields.count() + this.ranges.count();
        return new Id<Part>(this.ranges.insert(source.position, bound.position, next) ?? next);
    }

    mark(): uint32 { return this.detached.mark(); }
    restore(this: mut<Remaining>, mark: uint32): void { this.detached.undo(mark); }
    present(part: Id<Part>): boolean { return this.detached.get(part) === null; }

    detach(this: mut<Remaining>, part: Id<Part>): void {
        if (!this.present(part)) throw new Error("A part was already detached");
        this.detached.set(part, empty());
    }
}
