import { Id } from "../base/id.js";
import type { Uint32Vector } from "../base/uint32-vector.js";
import type { borrow, ImplicitlyCopyable, uint32 } from "../platform/core.js";
import type { Completions } from "./events.js";
import type { SyntaxForm } from "./forms.js";
import type { Node, NodeId } from "./node.js";

// A file acquires a program position only after resolving its imports.
// Relative edges survive that placement unchanged.
export class Child implements ImplicitlyCopyable {
    readonly offset: uint32;

    constructor(offset: uint32) { this.offset = offset; }

    of(parent: NodeId): NodeId { return new Id<Node>(parent.position + this.offset); }
}

export class Siblings implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        this.first = first;
        this.count = count;
    }
}

// Pending completions are in reverse order. Offsets are in source order.
export class Children {
    private readonly events: borrow<Completions>;
    private readonly pending: borrow<Uint32Vector>;
    private readonly offsets: borrow<Uint32Vector>;
    private readonly start: uint32;
    readonly count: uint32;

    constructor(events: Completions, pending: Uint32Vector, offsets: Uint32Vector, start: uint32) {
        this.events = events;
        this.pending = pending;
        this.offsets = offsets;
        this.start = start;
        this.count = offsets.count() - start;
    }

    at(slot: uint32): Child { return new Child(this.offsets.at(this.start + slot)); }
    last(): Child { return this.at(this.count - 1); }
    optional(slot: uint32): Child | null { return slot < this.count ? this.at(slot) : null; }

    form(slot: uint32): SyntaxForm {
        return this.events.at(this.pending.at(this.pending.count() - 1 - slot)).form();
    }

    has(slot: uint32, form: SyntaxForm): boolean {
        return slot < this.count && this.form(slot).same(form);
    }

    from(first: uint32): Siblings { return new Siblings(first, this.count - first); }
}
