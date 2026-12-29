/** [lld]
 * Data and work: Findings of a check that is made once and was made in a trial. Keep them there, and report them
 *   outside of one
 * Excludes: deciding what is checked again
 */

import { design } from "../design.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Reports } from "./reports.js";

export class Withheld {
    constructor() {
        design();
    }

    none(): boolean {
        design();
    }

    settle(this: mut<Withheld>, before: uint32, reports: mut<Reports>): boolean {
        design();
    }
}
