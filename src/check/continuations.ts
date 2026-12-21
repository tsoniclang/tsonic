import type { NodeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { invalidRange, type mut, type uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { BodyBuilder } from "./contexts.js";

export class Crossing {
    readonly kind: "Crossing" = "Crossing";
    readonly cut: NodeId;
    readonly previous: Crossing | null;

    constructor(cut: NodeId, previous: Crossing | null) {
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
    private live: List<Holding> | null = null;

    constructor(kind: "Await" | "Yield", type: TypeId) {
        this.kind = kind;
        this.type = type;
    }

    reach(this: mut<Suspension>): void { this.live = new List<Holding>(); }
    reached(): boolean { return this.live !== null; }

    keep(this: mut<Suspension>, holding: Holding): void {
        if (this.live === null) throw new Error("Holding on an unreachable suspension");
        this.live.append(holding);
    }

    count(): uint32 { return this.live?.count() ?? 0; }

    at(index: uint32): Holding {
        if (this.live === null) invalidRange("Unreachable suspension");
        return this.live.at(index);
    }
}

export class Continuations {
    private readonly pending = new List<Holding>();

    mark(): uint32 { return this.pending.count(); }

    rewind(this: mut<Continuations>, mark: uint32): void {
        while (this.pending.count() > mark) this.pending.pop();
    }

    retain(this: mut<Continuations>, cut: NodeId, source: NodeId, role: "Binding" | "Prepared"): void {
        this.pending.append(new Holding(cut, source, role));
    }

    publish(this: mut<Continuations>, builder: mut<BodyBuilder>): void {
        if (this.pending.count() === 0) return;
        const seen = new PairIndex();
        for (let index: uint32 = 0; index < this.pending.count(); index += 1) {
            const item = this.pending.at(index);
            if (seen.insert(item.cut.index(), item.source.index(), 0) !== null) continue;
            const operation = builder.action(item.cut);
            if (operation?.kind !== "Await" && operation?.kind !== "Yield") throw new Error("Missing suspension");
            operation.keep(item);
        }
        this.rewind(0);
    }
}
