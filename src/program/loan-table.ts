import { type Uint32Vector, zeros } from "../base/uint32-vector.js";
import type { PlaceId } from "../core/place.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List } from "../platform/list.js";
import type { PlaceStart } from "./loan-place.js";

// A place in one body.
export class BodyPlace implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly place: PlaceId;

    constructor(body: uint32, place: PlaceId) {
        this.body = body;
        this.place = place;
    }
}

// The loan `to` comes from `from`: it is the same loan, or a loan of something that is reached from there.
export class LoanEdge implements ImplicitlyCopyable {
    readonly from: uint32;
    readonly to: uint32;
    // The way goes into another object: the field of a `@reference` object, an element of a list, a value of a map, or a shared value.
    readonly crosses: boolean;
    // What is lent. Null if both are the same loan, or if a release or an operation lends a part.
    readonly place: BodyPlace | null;
    // The last steps of the place that belong to the way.
    readonly steps: uint32;

    constructor(from: uint32, to: uint32, crosses: boolean, place: BodyPlace | null, steps: uint32) {
        this.from = from;
        this.to = to;
        this.crosses = crosses;
        this.place = place;
        this.steps = steps;
    }
}

// The edges while they are collected.
export class LoanTable {
    edges: List<LoanEdge>;
    // What is done through the loan of a node.
    replaced: Uint32Vector;
    changed: Uint32Vector;
    compared: Uint32Vector;

    constructor(nodes: uint32) {
        this.replaced = zeros(nodes);
        this.changed = zeros(nodes);
        this.compared = zeros(nodes);
        this.edges = createList<LoanEdge>();
    }

    same(this: mut<LoanTable>, from: uint32 | null, to: uint32 | null): void {
        if (from !== null && to !== null) appendRow(this.edges, new LoanEdge(from, to, false, null, 0));
    }

    // Both always have one form, because a caller cannot know which of them it reaches.
    unify(this: mut<LoanTable>, left: uint32, right: uint32): void {
        this.same(left, right);
        this.same(right, left);
    }

    // A loan of this place begins.
    lend(this: mut<LoanTable>, start: PlaceStart, to: uint32, place: BodyPlace): void {
        appendRow(this.edges, new LoanEdge(start.node, to, start.crosses, place, start.rest));
    }

    // The part of a value is released with it, or an operation lends it.
    part(this: mut<LoanTable>, from: uint32, to: uint32, crosses: boolean): void {
        appendRow(this.edges, new LoanEdge(from, to, crosses, null, 0));
    }

    write(this: mut<LoanTable>, start: PlaceStart): void {
        if (!start.lent) return;
        if (start.whole) this.replaced.replace(start.node, 1);
        else this.changed.replace(start.node, 1);
    }
}
