import type { NodeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { Error, invalidRange, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { BodyBuilder } from "./contexts.js";

export class Crossing {
    readonly kind: "Crossing";
    readonly cut: NodeId;
    readonly previous: Crossing | null;

    constructor(cut: NodeId, previous: Crossing | null) {
        this.kind = "Crossing";
        this.cut = cut;
        this.previous = previous;
    }
}

export function joinCuts(first: Crossing, second: Crossing, site: Span, reports: mut<Reports>): Crossing | null {
    if (first.previous === second) return first;
    const seen = new PairIndex();
    for (let current: Crossing | null = first; current !== null; current = current.previous) {
        if (!reports.admitWork("flow", 1, site)) return null;
        seen.insert(current.cut.index(), 0, 0);
    }
    let result = first;
    for (let current: Crossing | null = second; current !== null; current = current.previous) {
        if (!reports.admitWork("flow", 1, site)) return null;
        if (seen.insert(current.cut.index(), 0, 0) === null) result = new Crossing(current.cut, result);
    }
    return result;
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
