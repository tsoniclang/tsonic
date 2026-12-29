/** [lld]
 * Owns: For each scope the owners that are there and the list from each one to the end
 * Excludes: What an owner contributes
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import { type mut } from "../../platform/core.js";
import { type ListId } from "../places/lists.js";
import type { Holdings, Records } from "../places/records.js";
import { type Request } from "./release.js";
import type { Scopes } from "../state/scopes.js";

export class Standing {
    constructor(body: Body, scopes: Scopes) {
        design();
    }

    departing(this: mut<Standing>, records: mut<Records>, held: Holdings, call: mut<Request>): ListId | null {
        design();
    }
}
