import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { Child, Siblings } from "./children.js";

// `{ a, b: c }` with `named`, or `[a, , b]`, in the place of a name.
export class Parts implements ImplicitlyCopyable {
    readonly named: boolean;
    readonly items: Siblings;

    constructor(named: boolean, items: Siblings) {
        this.named = named;
        this.items = items;
    }
}

// `field: target = other`. The target is a new name, other parts, or a place that an assignment writes.
export class Part implements ImplicitlyCopyable {
    // Null for a position.
    readonly field: Child | null;
    readonly target: Child;
    readonly other: Child | null;

    constructor(field: Child | null, target: Child, other: Child | null) {
        this.field = field;
        this.target = target;
        this.other = other;
    }
}

// `...target`, always the last one.
export class RestPart implements ImplicitlyCopyable {
    readonly target: Child;

    constructor(target: Child) {
        this.target = target;
    }
}

// A position without a name.
export class GapPart implements ImplicitlyCopyable {}

// A new name for a part. It is what a use of the name leads to.
export class PartName implements ImplicitlyCopyable {
    readonly name: Child;

    constructor(name: Child) {
        this.name = name;
    }
}

export type Destructured = Parts | Part | RestPart | GapPart | PartName;
