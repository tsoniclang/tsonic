/** [lld]
 * Owns: What a body does that ties it to its thread, over all bodies, and the demands that wait for the answer
 * Excludes: Which types have the capability
 */

import { design } from "../../design.js";
import { type BodyId } from "../../core/storage/key.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type owned, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type Span } from "../../source/span.js";
import { Callers } from "../effects/callers.js";
import type { Course } from "../effects/course.js";
import { Owner } from "../places/demands.js";
import type { Outcome } from "../../core/bodies/verified.js";
import type { Records } from "../places/records.js";

export class Runner implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class ThreadTie implements ImplicitlyCopyable {
    readonly site: Span;
    readonly operation: string;

    constructor(site: Span, operation: owned<string>) {
        design();
    }
}

export class Threads {
    constructor() {
        design();
    }

    tie(this: mut<Threads>, owner: Owner, reason: ThreadTie): void {
        design();
    }

    call(this: mut<Threads>, owner: Owner, body: BodyId): void {
        design();
    }

    need(this: mut<Threads>, site: Span, body: BodyId): void {
        design();
    }

    outgoing(): Callers<Runner> {
        design();
    }

    reason(body: BodyId): ThreadTie | null {
        design();
    }

    called(body: BodyId, outgoing: Callers<Runner>): List<BodyId> {
        design();
    }

    solve(this: mut<Threads>, reports: mut<Reports>): boolean {
        design();
    }
}

export function declaration(records: Records, slot: SlotId): Span {
    design();
}

export function relate(
    threads: mut<Threads>,
    owner: Owner,
    records: Records,
    outcomes: List<Outcome>,
    course: Course,
): void {
    design();
}
