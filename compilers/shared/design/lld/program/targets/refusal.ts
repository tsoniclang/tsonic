/** [lld]
 * Owns: Attribute a refusal to the selected source site
 * Excludes: Language checking
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { SourceSite } from "../rows/program.js";
export { SourceSite, siteOf } from "../rows/program.js";

export class Refusal implements ImplicitlyCopyable {
    readonly code: string;
    readonly message: string;
    readonly site: SourceSite | null;
    related: SourceSite | null;

    constructor(code: string, message: string, site: SourceSite | null) {
        design();
    }
}

export function unsupported(target: string, feature: string, site: SourceSite | null): Refusal {
    design();
}
