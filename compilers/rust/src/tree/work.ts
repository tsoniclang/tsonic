import { PairIndex } from "@base/identity/pair-index";
import { type owned, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import type { Type } from "./type.js";
import { Rows } from "./rows.js";

export class Queue implements ImplicitlyCopyable {
    readonly name: string;
    readonly executor: string | null;
    constructor(name: owned<string>, executor: owned<string | null>) {
        this.name = name;
        this.executor = executor;
    }
}

// Each alternative owns either one checked end or the unvisited suffix
// of a collection. A continuation identifies the exact child alternative.
export class Work implements ImplicitlyCopyable {
    readonly queue: Queue;
    readonly type: Type;
    readonly action: string;
    readonly child: uint32 | null;
    constructor(queue: Queue, type: Type, action: owned<string>, child: uint32 | null) {
        this.queue = queue;
        this.type = type;
        this.action = action;
        this.child = child;
    }
}

export function groupName(group: uint32): string {
    return concat("EndGroup", decimal(group));
}

export class Queues {
    private index: PairIndex;
    groups: Rows<Queue>;
    work: Rows<Work>;

    constructor() {
        this.index = new PairIndex();
        this.groups = new Rows<Queue>();
        this.work = new Rows<Work>();
    }

    group(this: mut<Queues>, index: uint32, executor: string | null): Queue {
        const found = this.index.lookup(index, 0);
        if (found !== null) {
            return this.groups.row(found);
        }
        const queue = new Queue(groupName(index), executor);
        const key = this.groups.add(queue);
        this.index.insert(index, 0, key.position);
        return queue;
    }

    add(this: mut<Queues>, item: Work): uint32 {
        const index = this.work.add(item);
        return index.position;
    }
}
