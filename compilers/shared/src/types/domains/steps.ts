import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { OrderedPositions } from "../../base/order/order.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type Declaration, type DeclarationId } from "../../names/declarations/declaration.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";

// A set of names, which `Records` keeps. Two records with the same names have the same set.
export class RecordNames implements ImplicitlyCopyable {
    readonly set: uint32;
    readonly start: uint32;
    readonly count: uint32;

    constructor(set: uint32, start: uint32, count: uint32) {
        this.set = set;
        this.start = start;
        this.count = count;
    }
}

// One step on the way to a loan: a declared field of a class, or a name in the set of names of a record type. The type of the
// record is no part of it, because the types of its fields change when type parameters are filled in.
// An even number is twice the position of a declaration, an odd one belongs to the row of a name among all sets.
export class LoanStep {}

export type StepId = Id<LoanStep>;
export type StepList = IdList<LoanStep>;

export function declaredStep(field: DeclarationId): StepId {
    return new Id<LoanStep>(field.position * 2);
}
export function namedStep(names: RecordNames, position: uint32): StepId {
    return new Id<LoanStep>((names.start + position) * 2 + 1);
}

// The field of a class, or null for a name of a record.
export function declaredField(step: StepId): DeclarationId | null {
    return (step.position & 1) === 0 ? new Id<Declaration>(step.position >> 1) : null;
}

// The row of the name among all sets, or null for a field of a class.
export function nameRow(step: StepId): uint32 | null {
    return (step.position & 1) === 0 ? null : step.position >> 1;
}

// The position in a record with these names, or null if the step is none of its fields.
export function recordPosition(step: StepId, names: RecordNames): uint32 | null {
    const row = nameRow(step);
    return row === null || row < names.start || row - names.start >= names.count ? null : row - names.start;
}

// The record types as they are written: the set of names of each, and which written field has which position.
export class RecordSites {
    private rows: PairIndex;
    private names: List<RecordNames>;
    private starts: Uint32Vector;
    private order: Uint32Vector;

    constructor() {
        this.rows = new PairIndex();
        this.names = createList<RecordNames>();
        this.starts = new Uint32Vector(0xffff_ffff);
        this.order = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<RecordSites>, site: NodeId, names: RecordNames, order: OrderedPositions): void {
        this.rows.insert(site.position, 0, rowCount(this.names));
        appendRow(this.names, names);
        this.starts.append(this.order.count());
        for (let position: uint32 = 0; position < names.count; position += 1) {
            this.order.append(order.at(position));
        }
    }

    // Null if the record type has an error of its own.
    at(site: NodeId): RecordNames | null {
        const row = this.rows.lookup(site.position, 0);
        return row === null ? null : rowAt(this.names, row);
    }

    // Which of the written fields has this position.
    written(site: NodeId, position: uint32): uint32 {
        const row = this.rows.lookup(site.position, 0);
        if (row === null) {
            throw new Error("Unknown record type");
        }
        return this.order.at(this.starts.at(row) + position);
    }
}
