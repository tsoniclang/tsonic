/** [lld] The parameter bindings determine the result origin before entering the body. Pass that same type node to the signature. */
/** [lld] Use the selected order of this body and domain for storage, splits and the frame. */
/** [lld]
 * Owns: One visit to the published definition body in its selected execution domain. Include each retained arrow at its declared site.
 * Initialize a separate owned input home by copying through the input read representation.
 * Excludes: Choosing an overload, interpreting proof operations or generating a second visitor.
 */

import type { Program } from "@program/rows/program";
import { design } from "../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Domain } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import type { Routine } from "../tree/routine.js";
import type { Link } from "./frame/link.js";

/** [lld] Borrow selectedBody, read needsFrame, assign homes in binding order, project cleanup once, bind the initial guard storage, and emit the root sequence. Initialize ordinary input homes in Signature.homes order before the root using the exact input name and destination mode. Suspended bodies install the same associations in the wrapper. An eager Task runs with the original parameters in scope. Its native return and any escaping failure construct already answered tasks. Do not retain borrowed parameters in an activation. Seal native continuations and return the single published routine, including a frame step for a suspended body. Open the block before binding the inputs so initialization of conditional parameters is in the body. Check frame.emission before accepting a routine, after close and resumed segments for a suspended body. Host and device use the same rule. */
export function writeBody(
    link: mut<Link>,
    program: Program,
    selection: Selection,
    number: uint32,
    domain: Domain,
): Routine {
    design();
}
