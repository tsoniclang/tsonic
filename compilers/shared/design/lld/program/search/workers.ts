/** [lld]
 * Owns: Every supply of a foreign function input, including incoming calls, owned captures and the closed types
 *   crossing with it
 * docs/language/LANGUAGE.md lines 625–650 permits a loan through the scoped
 * join. RESOURCES.md lines 428–436 and 448 require a proof of every known
 * callback and its captures, including shared access for a read loan.
 * LANGUAGE.md lines 557–565 gives no promise for an unqualified value.
 * Prove every whole supplier through moves, copies and widening, including
 * the original input or capture of an overwritten slot. Require all arms
 * to pass under the same transfer, capability and scope. Link an invalid
 * capture or unknown write to its transfer. Reject mutable escapes and
 * do not accept an ungrounded cycle as evidence. At any slot whose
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
