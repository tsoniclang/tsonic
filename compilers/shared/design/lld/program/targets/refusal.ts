/** [lld]
 * Owns: Attribute a refusal to the selected source site
 * Excludes: Language checking
 */

import { design } from "../../design.js";
import type { Origin } from "../../core/storage/origin.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { Program } from "../rows/program.js";

export class SourceSite implements ImplicitlyCopyable {
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;

    constructor(instance: string, source: string, start: uint32) {
        design();
    }
}

export function siteOf(program: Program, origin: Origin): SourceSite {
    design();
}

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
