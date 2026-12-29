/** [lld]
 * Owns: Attribute a refusal to the selected source site
 * Excludes: Language checking
 */

import { design } from "../../design.js";
import { Refusal, type SourceSite } from "../rows/program.js";
export { Refusal, SourceSite, siteOf } from "../rows/program.js";

export function unsupported(target: string, feature: string, site: SourceSite | null): Refusal {
    design();
}
