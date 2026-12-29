/** [lld]
 * Owns: Attach an emitted closure routine to its native environment.
 * Excludes: Reading code from the closure declaration.
 */

import type { ClosureId } from "@core/storage/key";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Routine } from "../../tree/routine.js";
import type { Link } from "../frame/link.js";

/** [lld] Write the selected environment by identity for every captured closure. Only a demanded host callable has a host routine. Device-only closures share the same environment order without a synthetic host body. */
export function writeClosure(link: mut<Link>, id: ClosureId, routine: Routine | null): void {
    design();
}
