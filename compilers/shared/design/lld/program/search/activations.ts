/** [lld]
 * Responsibility: Collect once, in an instance set of its own, what the group and the program will need, to find the
 *   closed keys that request a value
 */

import { design } from "../../design.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Demand } from "../applications/demand.js";
import { Applied, AppliedRequests, type Requests } from "../templates/requests.js";
import type { SearchInputs } from "./search.js";
import type { Source } from "../applications/translation.js";
import type { Waiting } from "./waiting.js";

export class Activations {
    constructor(bindings: Bindings, inputs: Requests, first: uint32) {
        design();
    }

    finish(this: owned<Activations>): AppliedRequests {
        design();
    }

    /** [lld] Lower each operand and the fragment through one BodyOutput over search constants and stamps. */
    fragment(
        this: mut<Activations>,
        headers: mut<Headers>,
        source: Source,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): boolean {
        design();
    }

    /** [lld] Use the same counter for this definition's required operands before reserving it. */
    definition(
        this: mut<Activations>,
        headers: mut<Headers>,
        source: Source,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): boolean {
        design();
    }

    /** [lld] Reborrow stamps for each application in waiting order, including requests inside operands. */
    texts(
        this: mut<Activations>,
        headers: mut<Headers>,
        group: mut<Demand>,
        inputs: mut<SearchInputs>,
        waiting: List<Waiting>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    /** [lld] Pass stamps through Search.next and each nested application until this round is closed. */
    expand(
        this: mut<Activations>,
        headers: mut<Headers>,
        group: mut<Demand>,
        inputs: mut<SearchInputs>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    /** [lld] Carry stamps across repeated rounds and thread claims without resetting on a discarded trial. */
    expandAll(
        this: mut<Activations>,
        headers: mut<Headers>,
        group: mut<Demand>,
        inputs: mut<SearchInputs>,
        earlier: List<Applied>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
