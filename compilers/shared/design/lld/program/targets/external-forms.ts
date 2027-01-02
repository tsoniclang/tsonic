/** [lld]
 * The native operations that one written body can call for every application of its class. A target proposes the
 * representative of each operation. Require the same declaration, open signature, overload, origins, receiver and modes.
 * What an argument alone decides, such as whether the work or the end of a returned T can fail, is not compared.
 * Keep each closed application for verification.
 */
import { design } from "../../design.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type ExternalId } from "../../core/storage/key.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./publication/select.js";

export class ExternalForms {
    constructor(program: Program, proposed: PairIndex) {
        design();
    }

    representative(id: ExternalId): ExternalId | null {
        design();
    }
}

/** [lld] One representative for each calling convention. */
export function selectedLinks(program: Program, selected: Selection, links: ExternalForms | null): PairIndex {
    design();
}
