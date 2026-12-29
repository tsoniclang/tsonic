import { PairIndex } from "../base/identity/pair-index.js";
import { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import { type RequirementTarget, SlotTarget } from "../core/operations/call.js";
import { type ExternalId, ExternalKey, type InstanceId, InstanceKey } from "../core/storage/key.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, move, type mut, type uint32 } from "../platform/core.js";
import type { TypeId, TypeList, TypeRange, TypeRow } from "../types/rows/type-rows.js";
import { Keys } from "./keys.js";

function selected(target: RequirementTarget): InstanceKey {
    return new InstanceKey(target.requirement, target.owner, target.actuals, null);
}

// A single requirement can occur under two bounds, and a method can have arguments of its own.
export class Witnesses {
    private applications: Keys;
    private methods: PairIndex;
    private externals: PairIndex;
    // The same for a receiver whose type is an interface.
    private slots: PairIndex;

    constructor() {
        this.applications = new Keys();
        this.methods = new PairIndex();
        this.externals = new PairIndex();
        this.slots = new PairIndex();
    }

    lookup(target: RequirementTarget): InstanceId | ExternalId | SlotTarget | null {
        const key = this.applications.lookup(selected(target));
        if (key === null) {
            return null;
        }
        const result = this.methods.lookup(key.position, target.head.position);
        if (result !== null) {
            return new Id<InstanceKey>(result);
        }
        const external = this.externals.lookup(key.position, target.head.position);
        if (external !== null) {
            return new Id<ExternalKey>(external);
        }
        const slot = this.slots.lookup(key.position, target.head.position);
        return slot === null ? null : new SlotTarget(slot);
    }

    remember(this: mut<Witnesses>, target: RequirementTarget, answer: InstanceId | ExternalId | SlotTarget): void {
        const key = this.applications.intern(selected(target));
        if (is<SlotTarget>(answer)) {
            this.slots.insert(key.position, target.head.position, answer.position);
        } else if (is<Id<ExternalKey>>(answer)) {
            this.externals.insert(key.position, target.head.position, answer.position);
        } else {
            this.methods.insert(key.position, target.head.position, answer.position);
        }
    }

    at(target: RequirementTarget): InstanceId | ExternalId | SlotTarget {
        const answer = this.lookup(target);
        if (answer === null) {
            throw new Error("Missing implementation of a selected requirement");
        }
        return answer;
    }
}

// The program owns the completed headers. Instances walks the two ordered sets of arguments.
export interface Projection {
    bound(target: RequirementTarget): TypeRange;
    term(range: TypeRange, index: uint32): TypeId;
    apply(this: mut<this>, term: TypeId, reports: mut<Reports>): TypeId | null;
    method(
        this: mut<this>,
        target: RequirementTarget,
        receiver: TypeId,
        wanted: TypeList,
        actuals: TypeList,
        reports: mut<Reports>,
    ): InstanceKey | SlotTarget | null;
}

function argumentsOf<P extends Projection>(
    projection: mut<P>,
    range: TypeRange,
    reports: mut<Reports>,
): IdList<TypeRow> | null {
    let result = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < range.count; i += 1) {
        const term = projection.term(range, i);
        const value = projection.apply(term, reports);
        if (value === null) {
            return null;
        }
        result.append(value);
    }
    return move(result);
}

export function witness<P extends Projection>(
    projection: mut<P>,
    target: RequirementTarget,
    reports: mut<Reports>,
): InstanceKey | SlotTarget | null {
    const owner = projection.apply(target.owner, reports);
    if (owner === null) {
        return null;
    }
    const bound = projection.bound(target);
    const wanted = argumentsOf(projection, bound, reports);
    if (wanted === null) {
        return null;
    }
    const actuals = argumentsOf(projection, target.actuals, reports);
    if (actuals === null) {
        return null;
    }
    return projection.method(target, owner, wanted, actuals, reports);
}
