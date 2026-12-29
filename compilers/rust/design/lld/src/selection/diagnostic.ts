/** [lld]
 * Owns: Failed compiler invariants with their original sites.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import { Refusal, type SourceSite } from "@program/targets/refusal";

export const internalCode = "RUST_INTERNAL";

export function internal(invariant: string, site: SourceSite | null): Refusal {
    design();
}
