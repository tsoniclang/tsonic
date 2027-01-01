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
export class VisitWork implements ImplicitlyCopyable {}
export class NativeWork implements ImplicitlyCopyable {}
export class ReleaseWork implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly executor: boolean;
    constructor(fails: boolean, executor: boolean) {
        this.fails = fails;
        this.executor = executor;
    }
}

export type EndWork = VisitWork | NativeWork | ReleaseWork;

export class RangeWork implements ImplicitlyCopyable {
    readonly child: uint32;
    constructor(child: uint32) {
        this.child = child;
    }
}
export class OptionalWork implements ImplicitlyCopyable {
    readonly child: uint32;
    constructor(child: uint32) {
        this.child = child;
    }
}
export class UnboxWork implements ImplicitlyCopyable {
    readonly child: uint32;
    constructor(child: uint32) {
        this.child = child;
    }
}

export class Work implements ImplicitlyCopyable {
    readonly queue: Queue;
    readonly type: Type;
    readonly action: EndWork | RangeWork | OptionalWork | UnboxWork;
    constructor(queue: Queue, type: Type, action: EndWork | RangeWork | OptionalWork | UnboxWork) {
        this.queue = queue;
        this.type = type;
        this.action = action;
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
