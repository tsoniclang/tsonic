/** [lld]
 * Owns: Output names for selected device instances and launch adapters.
 * Excludes: A second table for matching suppliers, proof instructions or origin searches.
 */

import { design } from "../../../design.js";
import type { PairIndex } from "@base/identity/pair-index";
import type { mut, uint32 } from "@platform/core";
import type { SourceSite } from "@program/rows/program";
import type { Invocation } from "@program/targets/control/bodies";
import type { ExpressionId } from "./expression.js";

/** [lld] One set of native symbols per selected device binding. */
export class KernelOutput {
    /** [lld] Already requested device helper declarations. */
    routines: PairIndex;
    /** [lld] Host wrappers keyed by the selected launch identity. */
    submissions: PairIndex;
    /** [lld] The native position input of the active kernel. */
    position: ExpressionId | null;
    constructor() {
        design();
    }
    /** [lld] Keep the original span for each device failure report. */
    allocation(this: mut<KernelOutput>, site: SourceSite): uint32 {
        design();
    }
    /** [lld] Request a typed helper for Invocation.device. Only a selected device edge supplies that number. */
    routine(this: mut<KernelOutput>, call: Invocation): uint32 {
        design();
    }
    /** [lld] Name one adapter using the shared launch identity for this formal. */
    submission(this: mut<KernelOutput>, launch: uint32): uint32 {
        design();
    }
    /** [lld] Use the selected device position without a host input. */
    at(): ExpressionId {
        design();
    }
}
