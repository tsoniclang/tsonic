import type { NodeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { Error, invalidRange, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { BodyBuilder } from "./contexts.js";

export class CrossingId implements ImplicitlyCopyable {
    readonly kind: "Crossing";
    private readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "Crossing";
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
            if (!reports.admitWork("flow", 1, site)) return null;
            const row = this.at(left);
            seen.insert(row.cut.index(), 0, 0);
            left = row.previous;
        }
        let result = first;
        let right: CrossingId | null = second;
        while (right !== null) {
            if (!reports.admitWork("flow", 1, site)) return null;
            const row = this.at(right);
            right = row.previous;
            if (seen.insert(row.cut.index(), 0, 0) === null) result = this.extend(row.cut, result);
        }
        return result;
    }
}

class Holding {
    readonly cut: NodeId;
    readonly source: NodeId;
    readonly role: "Binding" | "Prepared";

    constructor(cut: NodeId, source: NodeId, role: "Binding" | "Prepared") {
        this.cut = cut;
        this.source = source;
        this.role = role;
    }
}

export class Suspension {
    readonly kind: "Await" | "Yield";
    readonly type: TypeId;
    private live: List<Holding> | null;

    constructor(kind: "Await" | "Yield", type: TypeId) {
        this.live = null;
        this.kind = kind;
        this.type = type;
    }

    reach(this: mut<Suspension>): void { this.live = createList<Holding>(); }
    reached(): boolean { return this.live !== null; }

    keep(this: mut<Suspension>, holding: Holding): void {
        if (this.live === null) throw new Error("Holding on an unreachable suspension");
        appendRow(this.live, holding);
    }

    count(): uint32 { return this.live === null ? 0 : rowCount(this.live); }

    at(index: uint32): Holding {
        if (this.live === null) invalidRange("Unreachable suspension");
        return rowAt(this.live, index);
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

    retain(this: mut<Continuations>, cut: NodeId, source: NodeId, role: "Binding" | "Prepared"): void {
        appendRow(this.pending, new Holding(cut, source, role));
    }

    publish(this: mut<Continuations>, builder: mut<BodyBuilder>): void {
        if (rowCount(this.pending) === 0) return;
        const seen = new PairIndex();
        for (let index: uint32 = 0; index < rowCount(this.pending); index += 1) {
            const item = rowAt(this.pending, index);
            if (seen.insert(item.cut.index(), item.source.index(), 0) !== null) continue;
            const operation = builder.action(item.cut);
            if (operation === null || (operation.kind !== "Await" && operation.kind !== "Yield")) throw new Error("Missing suspension");
            operation.keep(item);
        }
        this.rewind(0);
    }
}
