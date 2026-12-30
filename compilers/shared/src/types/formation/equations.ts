import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId, TypeRange, TypeRow } from "../rows/type-rows.js";

export class Equation implements ImplicitlyCopyable {
    readonly subject: TypeId;
    readonly predicate: TypeId;
    readonly captures: TypeRange;
    readonly result: TypeId;
    readonly site: NodeId;

    constructor(subject: TypeId, predicate: TypeId, captures: TypeRange, result: TypeId, site: NodeId) {
        this.subject = subject;
        this.predicate = predicate;
        this.captures = captures;
        this.result = result;
        this.site = site;
    }
}

class Cases {
    rows: List<Equation>;
    fallback: TypeId | null;

    constructor() {
        this.rows = createList<Equation>();
        this.fallback = null;
    }
}

export class Equations {
    private heads: PairIndex;
    private entries: List<Cases>;

    constructor() {
        this.heads = new PairIndex();
        this.entries = createList<Cases>();
    }

    private extend(this: mut<Equations>, head: TypeId): mut<Cases> {
        const next = rowCount(this.entries);
        const known = this.heads.insert(head.position, 0, next);
        if (known === null) {
            appendRow(this.entries, new Cases());
        }
        let entry = editRow(this.entries, known ?? next);
        if (entry.fallback !== null) {
            throw new Error("Closed type equations");
        }
        return entry;
    }

    count(): uint32 {
        return this.heads.count();
    }

    head(index: uint32): TypeId {
        return new Id<TypeRow>(this.heads.leftAt(index));
    }

    append(this: mut<Equations>, head: TypeId, row: Equation): void {
        let entry = this.extend(head);
        appendRow(entry.rows, row);
    }

    finish(this: mut<Equations>, head: TypeId, fallback: TypeId): void {
        let entry = this.extend(head);
        entry.fallback = fallback;
    }

    at(head: TypeId, position: uint32): Equation | null {
        const index = this.heads.lookup(head.position, 0);
        if (index === null) {
            return null;
        }
        const entry = rowAt(this.entries, index);
        return position < rowCount(entry.rows) ? rowAt(entry.rows, position) : null;
    }

    fallback(head: TypeId): TypeId {
        const index = this.heads.lookup(head.position, 0);
        const value = index === null ? null : rowAt(this.entries, index).fallback;
        if (value === null) {
            throw new Error("Incomplete type equations");
        }
        return value;
    }
}
