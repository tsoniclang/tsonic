/** [lld]
 * Data and work: Walk occurrences in source order and record type and value answers
 * Excludes: skipping unreachable code
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Links } from "../modules/links.js";
import type { Declarations } from "../bindings/members.js";
import { type Resolution } from "../modules/resolution.js";

export class Resolver {
    constructor(
        syntax: Syntax,
        declared: mut<Declarations>,
        links: Links,
        rows: mut<Resolution>,
        reports: mut<Reports>,
    ) {
        design();
    }

    run(this: mut<Resolver>): boolean {
        design();
    }

    late(this: mut<Resolver>, node: uint32, definition: uint32): boolean {
        design();
    }
}
