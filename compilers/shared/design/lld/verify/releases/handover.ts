/** [lld]
 * Owns: What one body does to the whole of what a caller has lent: writes, and calls that get it. DROP03 and FINISH03
 * Excludes: Calls of calls, which are in verify/places/demands
 */

import { design } from "../../design.js";
import { UseEvidence } from "../places/chains.js";
import type { ClosureBuild } from "../../core/operations/build.js";
import { type Call } from "../../core/operations/call.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Reach } from "../state/entries.js";
import type { Ledger } from "../places/access.js";
import { Crossings } from "../effects/crossings.js";
import { type Evidence } from "../state/evidence.js";
import { type DemandId, type Demands, type Owner } from "../places/demands.js";
import { Misuse } from "../places/journal.js";
import type { Lending } from "../state/supports.js";
import type { Threads } from "../obligations/threads.js";
import type { TypeId } from "../../types/rows/type-rows.js";

export class Handover {
    readonly owner: Owner;
    demands: mut<Demands, demands>;
    threads: mut<Threads, threads>;
    readonly request: Span | null;
    crossings: Crossings;
    uses: UseEvidence;
    active: boolean;

    constructor(owner: Owner, demands: mut<Demands>, threads: mut<Threads>, request: Span | null) {
        design();
    }

    first(this: mut<Handover>, operation: OperationId): boolean {
        design();
    }

    keepsInput(this: mut<Handover>, evidence: Evidence, input: uint32, type: TypeId): boolean {
        design();
    }

    refuse(this: mut<Handover>, callee: DemandId | null, by: OperationId, finding: Misuse): void {
        design();
    }

    wrote(this: mut<Handover>, ledger: mut<Ledger>, reach: Reach, operation: OperationId): void {
        design();
    }

    called(this: mut<Handover>, ledger: mut<Ledger>, held: Lending, row: Call): void {
        design();
    }

    captured(this: mut<Handover>, ledger: mut<Ledger>, held: Lending, row: ClosureBuild): void {
        design();
    }
}
