import { chargeFlow } from "../diagnostics/dimensions.js";
import { type NodeId } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";

export class CrossingId implements ImplicitlyCopyable {
    private readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }

    index(): uint32 { return this.position; }
}

export class Crossing implements ImplicitlyCopyable {
    readonly cut: NodeId;
    readonly previous: CrossingId | null;

    constructor(cut: NodeId, previous: CrossingId | null) {
        this.cut = cut;
        this.previous = previous;
    }
}

export class Crossings {
    private rows: List<Crossing>;

    constructor() {
        this.rows = createList<Crossing>();
    }

    extend(this: mut<Crossings>, cut: NodeId, previous: CrossingId | null): CrossingId {
        const id = new CrossingId(rowCount(this.rows));
        appendRow(this.rows, new Crossing(cut, previous));
        return id;
    }

    at(id: CrossingId): Crossing { return rowAt(this.rows, id.index()); }

    join(this: mut<Crossings>, first: CrossingId, second: CrossingId, site: Span, reports: mut<Reports>): CrossingId | null {
        const previous = this.at(first).previous;
        if (previous !== null && previous.index() === second.index()) return first;
        let seen = new PairIndex();
        let left: CrossingId | null = first;
        while (left !== null) {
            if (!reports.admitWork(chargeFlow, 1, site)) return null;
            const row = this.at(left);
            seen.insert(row.cut.position, 0, 0);
            left = row.previous;
        }
        let result = first;
        let right: CrossingId | null = second;
        while (right !== null) {
            if (!reports.admitWork(chargeFlow, 1, site)) return null;
            const row = this.at(right);
            right = row.previous;
            if (seen.insert(row.cut.position, 0, 0) === null) result = this.extend(row.cut, result);
        }
        return result;
    }
}

export class Holding implements ImplicitlyCopyable {
    readonly cut: NodeId;
    readonly source: NodeId;
    readonly prepared: boolean;

    constructor(cut: NodeId, source: NodeId, prepared: boolean) {
        this.cut = cut;
        this.source = source;
        this.prepared = prepared;
    }
}

export class Continuations {
    private pending: List<Holding>;

    constructor() {
        this.pending = createList<Holding>();
    }

    mark(): uint32 { return rowCount(this.pending); }

    rewind(this: mut<Continuations>, mark: uint32): void {
        while (rowCount(this.pending) > mark) popRow(this.pending);
    }

    retainBinding(this: mut<Continuations>, cut: NodeId, source: NodeId): void {
        appendRow(this.pending, new Holding(cut, source, false));
    }

    retainPrepared(this: mut<Continuations>, cut: NodeId, source: NodeId): void {
        appendRow(this.pending, new Holding(cut, source, true));
    }

    at(index: uint32): Holding { return rowAt(this.pending, index); }
}
