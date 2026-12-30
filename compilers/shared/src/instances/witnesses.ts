import { PairIndex } from "../base/identity/pair-index.js";
import { Id } from "../base/identity/id.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { NumericOperation } from "../types/domains/operators.js";
import { IdList } from "../base/identity/list.js";
import { type RequirementTarget, SlotTarget } from "../core/operations/call.js";
import { type ExternalId, type InstanceId, InstanceKey } from "../core/storage/key.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import type { TypeId, TypeList, TypeRange, TypeRow } from "../types/rows/type-rows.js";
import { Keys } from "./keys.js";

export class StringJoin implements ImplicitlyCopyable {}
export type PrimitiveWitness = NumericOperation | StringJoin;
export type ProjectedWitness = InstanceKey | SlotTarget | PrimitiveWitness;
export type SelectedWitness = InstanceId | ExternalId | SlotTarget | PrimitiveWitness;

function selected(target: RequirementTarget): InstanceKey {
    return new InstanceKey(target.requirement, target.owner, target.actuals, null);
}

// The receiver, requirement and method arguments identify the application.
// Its applied signature and the kind and identity of its head select the witness.
export class Witnesses {
    private applications: Keys;
    private contracts: PairIndex;
    private choices: PairIndex;
    private entries: PairIndex;
    private answers: List<SelectedWitness>;

    constructor() {
        this.applications = new Keys();
        this.contracts = new PairIndex();
        this.choices = new PairIndex();
        this.entries = new PairIndex();
        this.answers = createList<SelectedWitness>();
    }

    lookup(target: RequirementTarget): SelectedWitness | null {
        const key = this.applications.lookup(selected(target));
        if (key === null) {
            return null;
        }
        const head = target.head;
        const signature = target.signature.position;
        const use = is<Id<TypeRow>>(head)
            ? this.contracts.lookup(head.position, signature)
            : this.choices.lookup(head.position, signature);
        const index = use === null ? null : this.entries.lookup(key.position, use);
        return index === null ? null : rowAt(this.answers, index);
    }

    remember(this: mut<Witnesses>, target: RequirementTarget, answer: SelectedWitness): void {
        const key = this.applications.intern(selected(target));
        const head = target.head;
        const signature = target.signature.position;
        const next = this.contracts.count() + this.choices.count();
        const prior = is<Id<TypeRow>>(head)
            ? this.contracts.insert(head.position, signature, next)
            : this.choices.insert(head.position, signature, next);
        if (this.entries.insert(key.position, prior ?? next, rowCount(this.answers)) === null) {
            appendRow(this.answers, answer);
        }
    }

    at(target: RequirementTarget): SelectedWitness {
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
    ): ProjectedWitness | null;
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
): ProjectedWitness | null {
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
