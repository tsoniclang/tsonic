/** [lld]
 * Responsibility: Collect once, in an instance set of its own, what the group and the program will need, to find the
 *   closed keys that request a value
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Demand } from "../applications/demand.js";
import { Applied, AppliedRequests, type Requests } from "../templates/requests.js";
import type { Templates } from "../templates/templates.js";
import type { Source } from "../applications/translation.js";
import type { Waiting } from "./waiting.js";

export class Activations {
    constructor(bindings: Bindings, inputs: Requests, first: uint32) {
        design();
    }

    finish(this: owned<Activations>): AppliedRequests {
        design();
    }

    fragment(this: mut<Activations>, headers: mut<Headers>, source: Source, reports: mut<Reports>): boolean {
        design();
    }

    definition(this: mut<Activations>, headers: mut<Headers>, source: Source, reports: mut<Reports>): boolean {
        design();
    }

    texts(
        this: mut<Activations>,
        headers: mut<Headers>,
        group: mut<Demand>,
        templates: Templates,
        waiting: List<Waiting>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    expand(
        this: mut<Activations>,
        headers: mut<Headers>,
        group: mut<Demand>,
        templates: mut<Templates>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    expandAll(
        this: mut<Activations>,
        headers: mut<Headers>,
        group: mut<Demand>,
        templates: mut<Templates>,
        earlier: List<Applied>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
