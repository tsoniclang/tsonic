/** [lld]
 * Owns: Rust syntax for work.
 * Visit the selected recursive group, drop natively or call the selected release with its failure
 * and executor requirements. Only iterator, optional and unbox continuations carry a child index.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import { type owned, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Type } from "./type.js";
import { Rows } from "./rows.js";

export class Queue implements ImplicitlyCopyable {
    readonly name: string;
    readonly executor: string | null;
    constructor(name: owned<string>, executor: owned<string | null>) {
        design();
    }
}

export class VisitWork implements ImplicitlyCopyable {}
export class NativeWork implements ImplicitlyCopyable {}
export class ReleaseWork implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly executor: boolean;
    constructor(fails: boolean, executor: boolean) {
        design();
    }
}

export type EndWork = VisitWork | NativeWork | ReleaseWork;

export class RangeWork implements ImplicitlyCopyable {
    readonly child: uint32;
    constructor(child: uint32) {
        design();
    }
}
export class OptionalWork implements ImplicitlyCopyable {
    readonly child: uint32;
    constructor(child: uint32) {
        design();
    }
}
export class UnboxWork implements ImplicitlyCopyable {
    readonly child: uint32;
    constructor(child: uint32) {
        design();
    }
}

export class Work implements ImplicitlyCopyable {
    readonly queue: Queue;
    readonly type: Type;
    readonly action: EndWork | RangeWork | OptionalWork | UnboxWork;
    constructor(queue: Queue, type: Type, action: EndWork | RangeWork | OptionalWork | UnboxWork) {
        design();
    }
}

export function groupName(group: uint32): string {
    design();
}

export class Queues {
    groups: Rows<Queue>;
    work: Rows<Work>;

    constructor() {
        design();
    }

    group(this: mut<Queues>, index: uint32, executor: string | null): Queue {
        design();
    }

    add(this: mut<Queues>, item: Work): uint32 {
        design();
    }
}
