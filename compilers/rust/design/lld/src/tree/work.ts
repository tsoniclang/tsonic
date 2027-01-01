/** [lld]
 * Owns: Rust syntax for work.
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

export class Work implements ImplicitlyCopyable {
    readonly queue: Queue;
    readonly type: Type;
    readonly action: string;
    readonly child: uint32 | null;
    constructor(queue: Queue, type: Type, action: owned<string>, child: uint32 | null) {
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
