/** [lld]
 * Owns: One visit to the closed body in its selected execution domain.
 * Excludes: Choosing an overload, interpreting proof operations or generating a second visitor.
 */

import { design } from "../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Domain } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";
import type { Refusal } from "@program/targets/refusal";
import type { Routine } from "../tree/routine.js";
import type { Link } from "./frame/link.js";

/** [lld] Borrow selectedBody, read needsFrame, assign homes in binding order, project cleanup once and emit the root sequence. Seal native continuations and return the single closed routine, including the pinned future only for a resumable activation. */
export function writeBody(link: mut<Link>, selection: Selection, number: uint32, domain: Domain): Routine | Refusal {
    design();
}
