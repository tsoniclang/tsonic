/** [lld]
 * Owns: Goes over source without a tree and knows where a literal between slashes can begin
 * Excludes: What is between the slashes
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { mut } from "../../platform/core.js";
import { type Completions } from "../events/events.js";
import type { Scanner } from "../tokens/scan.js";

export class Skim {
    constructor(begins: boolean) {
        design();
    }

    pass(this: mut<Skim>, scanner: mut<Scanner>): void {
        design();
    }
}

export function passBlock(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    design();
}
