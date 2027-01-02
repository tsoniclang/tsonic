/** [lld]
 * Read the exact symbolic arrow id from a replay. Use the consecutive ids only for an ordinary group.
 * Owns: Verify a function and its arrows, check closed outcomes against their renumbered template and register
 *   conversions of declared functions
 * Excludes: The order of the groups
 */

import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import type { Constant } from "../../core/storage/constant.js";
import { type InstanceId } from "../../core/storage/key.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { GroupCode } from "../../instances/template.js";
import { type mut, type owned } from "../../platform/core.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type Demands } from "../../verify/places/demands.js";
import type { Effects } from "../../verify/effects/effects.js";
import { convert } from "../../verify/releases/retention.js";
import type { Threads } from "../../verify/obligations/threads.js";
import type { Demand } from "../applications/demand.js";
import type { Facts, Group } from "../applications/pending.js";

export function uncontained(demand: Demand, id: DeclarationId): Finding {
    design();
}

export function contained(demand: Demand, position: InstanceId, effects: Effects, reports: mut<Reports>): boolean {
    design();
}

export class Groups {
    constructor(facts: Facts, effects: Effects) {
        design();
    }

    check(
        input: owned<Group>,
        constants: Arena<Constant>,
        demands: mut<Demands>,
        threads: mut<Threads>,
        reports: mut<Reports>,
    ): GroupCode | null {
        design();
    }

    convert(constants: Arena<Constant>, demands: mut<Demands>): void {
        design();
    }
}
