/** [lld]
 * Owns: Demands from definitions, templates, type arguments and transferred functions. Supply the solver with the
 *   exact arrow and capture position proved by search
 * Excludes: What a body does
 */

import { design } from "../../design.js";
import { type BodyId } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import type { Threads } from "../../verify/obligations/threads.js";
import type { Demand } from "../applications/demand.js";
import type { Proof } from "./templates.js";

export class Bonds {
    claimed: uint32;

    constructor() {
        design();
    }

    define(
        this: mut<Bonds>,
        headers: Headers,
        demand: mut<Demand>,
        proof: Proof,
        position: uint32,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    worker(this: mut<Bonds>, site: Span, body: BodyId): void {
        design();
    }

    collect(this: mut<Bonds>, headers: mut<Headers>, demand: mut<Demand>, reports: mut<Reports>): boolean {
        design();
    }

    apply(threads: mut<Threads>): void {
        design();
    }
}
