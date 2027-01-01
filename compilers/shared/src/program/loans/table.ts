import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { PlaceId } from "../../core/storage/place.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowCount } from "../../platform/list.js";
import type { PlaceStart } from "./place.js";

// Both nodes are the same loan.
export class SameLoan implements ImplicitlyCopyable {}

// A release or an operation lends a part of a value. No place of a body names it.
export class LentPart implements ImplicitlyCopyable {
    // The part is in another object.
    readonly crosses: boolean;

    constructor(crosses: boolean) {
        this.crosses = crosses;
    }
}

// A place in one body that is lent.
export class LentPlace implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly place: PlaceId;
    // The last steps of the place that belong to the way.
    readonly steps: uint32;
    readonly whole: boolean;
    // The way goes into another object: the field of a `@reference` object, or an element of a list.
    readonly crosses: boolean;

    constructor(body: uint32, place: PlaceId, start: PlaceStart) {
        this.body = body;
        this.place = place;
        this.steps = start.rest;
        this.whole = start.whole;
        this.crosses = start.crosses;
    }
}

export type LoanRelation = SameLoan | LentPlace | LentPart;

// The loan `to` comes from `from`: it is the same loan, or a loan of something that is reached from there.
export class LoanEdge implements ImplicitlyCopyable {
    readonly from: uint32;
    readonly to: uint32;
    readonly relation: LoanRelation;

    constructor(from: uint32, to: uint32, relation: LoanRelation) {
        this.from = from;
        this.to = to;
        this.relation = relation;
    }

    // Whether `to` is the same loan and not one of a part.
    same(): boolean {
        return is<SameLoan>(this.relation);
    }

    // The place that is lent, if a body names one.
    place(): LentPlace | null {
        const relation = this.relation;
        return is<LentPlace>(relation) ? relation : null;
    }

    // Whether `to` is reached through another object than `from`.
    crosses(): boolean {
        const relation = this.relation;
        return is<LentPlace>(relation) ? relation.crosses : is<LentPart>(relation) && relation.crosses;
    }
}

// The next site in the same chain is previous - 1, with zero for the end.
export class LoanWrite implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly operation: OperationId;
    readonly previous: uint32;

    constructor(body: uint32, operation: OperationId, previous: uint32) {
        this.body = body;
        this.operation = operation;
        this.previous = previous;
    }
}

// The edges while they are collected.
export class LoanTable {
    edges: List<LoanEdge>;
    writes: List<LoanWrite>;
    // What is done through the loan of a node.
    replaced: Uint32Vector;
    changed: Uint32Vector;
    compared: Uint32Vector;
    // For the view of an interface: a value of it has the object itself.
    owned: Uint32Vector;

    constructor(nodes: uint32) {
        this.replaced = zeros(nodes);
        this.changed = zeros(nodes);
        this.compared = zeros(nodes);
        this.owned = zeros(nodes);
        this.edges = createList<LoanEdge>();
        this.writes = createList<LoanWrite>();
    }

    same(this: mut<LoanTable>, from: uint32 | null, to: uint32 | null): void {
        if (from !== null && to !== null) {
            appendRow(this.edges, new LoanEdge(from, to, new SameLoan()));
        }
    }

    // Both always have one form, because a caller cannot know which of them it reaches.
    unify(this: mut<LoanTable>, left: uint32, right: uint32): void {
        this.same(left, right);
        this.same(right, left);
    }

    // A loan of this place begins.
    lend(this: mut<LoanTable>, start: PlaceStart, to: uint32, body: uint32, place: PlaceId): void {
        appendRow(this.edges, new LoanEdge(start.node, to, new LentPlace(body, place, start)));
    }

    // The part of a value is released with it, or an operation lends it.
    part(this: mut<LoanTable>, from: uint32, to: uint32, crosses: boolean): void {
        appendRow(this.edges, new LoanEdge(from, to, new LentPart(crosses)));
    }

    change(this: mut<LoanTable>, node: uint32, whole: boolean, body: uint32, operation: OperationId): void {
        const previous = whole ? this.replaced.at(node) : this.changed.at(node);
        appendRow(this.writes, new LoanWrite(body, operation, previous));
        const head = rowCount(this.writes);
        if (whole) {
            this.replaced.replace(node, head);
        } else {
            this.changed.replace(node, head);
        }
    }

    write(this: mut<LoanTable>, start: PlaceStart, body: uint32, operation: OperationId): void {
        if (start.lent) {
            this.change(start.node, start.whole, body, operation);
        }
    }
}
