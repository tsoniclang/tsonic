/** [lld]
 * Owns: Every supply of a foreign function input, including incoming calls, owned captures and the closed types
 *   crossing with it
 * Follow the unique whole-value supplier through moves, copies and widening. At any slot whose
 * declared function type already proves the required thread capability, that proof suffices even
 * if the receiver has a less specific type. An unqualified call result supplies no such proof.
 * A kernel still needs the function identity and follows the origin without this stopping rule.
 * Excludes: Solving the thread graph
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Demand } from "../applications/demand.js";
import type { Pending } from "../applications/pending.js";
import type { ProgramRows } from "../rows/program.js";
import type { Bonds } from "../templates/bonds.js";

export class Workers {
    constructor(headers: mut<Headers>, bonds: mut<Bonds>, reports: mut<Reports>) {
        design();
    }

    // Record the thread capability proved for each closed capture, including
    // environments reached through forwarded and nested callables.
    prove(this: mut<Workers>, pending: Pending, rows: mut<ProgramRows>, demand: Demand): boolean {
        design();
    }
}
