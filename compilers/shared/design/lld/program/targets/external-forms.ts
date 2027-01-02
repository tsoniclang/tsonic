/** [lld]
 * The native operations that one written body can call for every application of its class. A target proposes the
 * representative of each operation. Require the same declaration, open signature, overload, origins, receiver and modes.
 * What an argument alone decides, such as whether the work or the end of a returned T can fail, is not compared.
 * Keep each closed application for verification.
 */
import { design } from "../../design.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type ExternalId } from "../../core/storage/key.js";
import { type mut } from "../../platform/core.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./publication/select.js";

export class ExternalForms {
    constructor(program: Program, proposed: PairIndex) {
        design();
    }

    representative(id: ExternalId): ExternalId | null {
        design();
    }

    /** [lld] The operation only keeps its inputs, so its native call is the same with and without the executor. Never for one that runs or ends an input. */
    settle(this: mut<ExternalForms>, id: ExternalId): void {
        design();
    }

    takesExecutor(id: ExternalId): boolean {
        design();
    }
}

/** [lld] One representative for each calling convention. A settled operation has one convention. */
export function selectedLinks(program: Program, selected: Selection, links: ExternalForms | null): PairIndex {
    design();
}
