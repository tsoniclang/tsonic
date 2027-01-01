import { move, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { Child, Siblings } from "../nodes/children.js";
import type { NameRole } from "../tokens/leaves.js";
import type { Production } from "../nodes/production.js";

// Intern names only after speculative type arguments and recovered items are discarded.
export class Spelling implements ImplicitlyCopyable {
    readonly role: NameRole;
    readonly decoded: string | null;

    constructor(role: NameRole, decoded: owned<string | null>) {
        this.role = role;
        this.decoded = decoded;
    }
}

type Content = Production | Spelling;

export class Completion implements ImplicitlyCopyable {
    readonly data: Content;
    readonly span: Span;
    readonly width: uint32;

    constructor(data: owned<Content>, span: Span, width: uint32) {
        this.data = move(data);
        this.span = span;
        this.width = width;
    }
}

// The roots of the current forest are in source order. Closing a production
// replaces the roots of its children with their parent, keeping the postorder.
export class Completions {
    private events: List<Completion>;
    private roots: List<uint32>;

    constructor() {
        this.events = createList<Completion>();
        this.roots = createList<uint32>();
    }

    count(): uint32 {
        return rowCount(this.events);
    }
    at(position: uint32): Completion {
        return rowAt(this.events, position);
    }
    lastEnd(): uint32 {
        return this.at(this.count() - 1).span.end();
    }
    nextChild(first: uint32): Child {
        return new Child(this.count() - first + 1);
    }
    rootCount(): uint32 {
        return rowCount(this.roots);
    }
    root(slot: uint32): uint32 {
        return rowAt(this.roots, slot);
    }

    private forget(this: mut<Completions>, first: uint32): void {
        while (rowCount(this.roots) > 0 && rowAt(this.roots, rowCount(this.roots) - 1) >= first) {
            popRow(this.roots);
        }
    }

    discard(this: mut<Completions>, first: uint32): void {
        this.forget(first);
        while (rowCount(this.events) > first) {
            popRow(this.events);
        }
    }

    text(this: mut<Completions>, role: NameRole, span: Span, decoded: string | null): void {
        this.leaf(new Spelling(role, decoded), span);
    }

    leaf(this: mut<Completions>, data: owned<Content>, span: Span): void {
        const index = this.count();
        appendRow(this.roots, index);
        appendRow(this.events, new Completion(move(data), span, 1));
    }

    // Takes the last node away. Its children are roots again.
    open(this: mut<Completions>): Completion {
        const last = popRow(this.events);
        popRow(this.roots);
        const first = this.count() + 1 - last.width;
        let ends = createList<uint32>();
        let end = this.count();
        while (end > first) {
            const width = this.at(end - 1).width;
            appendRow(ends, end - 1);
            end -= width;
        }
        while (rowCount(ends) !== 0) {
            appendRow(this.roots, popRow(ends));
        }
        return last;
    }

    // Another form for a root with the same children.
    replace(this: mut<Completions>, slot: uint32, data: owned<Production>): void {
        const index = this.root(slot);
        const event = this.at(index);
        const changed = new Completion(move(data), event.span, event.width);
        exchangeRow(this.events, index, move(changed));
    }

    close(this: mut<Completions>, data: owned<Production>, span: Span, first: uint32): void {
        this.forget(first);
        const index = this.count();
        appendRow(this.roots, index);
        appendRow(this.events, new Completion(move(data), span, index - first + 1));
    }
}

export class Children {
    private readonly events: borrow<Completions, events>;
    private readonly first: uint32;
    private readonly start: uint32;
    readonly count: uint32;

    constructor(events: Completions, first: uint32) {
        let start = events.rootCount();
        while (start > 0 && events.root(start - 1) >= first) {
            start -= 1;
        }
        this.events = events;
        this.first = first;
        this.start = start;
        this.count = events.rootCount() - start;
    }

    at(slot: uint32): Child {
        const end = this.events.root(this.start + slot);
        const start = end + 1 - this.events.at(end).width;
        return new Child(start - this.first + 1);
    }

    last(): Child {
        return this.at(this.count - 1);
    }
    optional(slot: uint32): Child | null {
        return slot < this.count ? this.at(slot) : null;
    }
    from(first: uint32): Siblings {
        return new Siblings(first, this.count - first);
    }

    data(slot: uint32): Content | null {
        if (slot >= this.count) {
            return null;
        }
        return this.events.at(this.events.root(this.start + slot)).data;
    }
}
