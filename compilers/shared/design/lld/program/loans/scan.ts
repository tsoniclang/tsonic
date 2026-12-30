/** [lld]
 * Owns: reading the operations, function types, interfaces and releases of a program for the edges and uses.
 * Visit the constants of a selection through the demand index, once per
 * distinct identity, without scanning constants outside the selection.
 * Unpack transfers each borrowed field's loan unchanged to its own result slot in layout order.
 * Include the slots for fields that the pattern leaves unnamed.
 * At a callable widening, each input of the seen type flows to the corresponding
 * supplier input. Its result flows from the supplier to the seen type. Keep the
 * direction of each loan across the conversion, including any retained loan.
 * For a loan returned across the external boundary preserve a direct edge
 * from each declared supplying input to that result. Use the receiver
 * offset of the exact signature and distinguish whole origins from parts.
 * Keep these links local to the call or its supplying callable type. The
 * outside node alone cannot identify the origin when a loan is stored.
 */

import { design } from "../../design.js";
import type { BodyList } from "../rows/body-list.js";
import { type LoanNodes } from "./nodes.js";
import { LoanTable } from "./table.js";
import type { Outside } from "../types/outside.js";
import type { Program } from "../rows/program.js";
import type { DemandIndex } from "../rows/demand.js";

export function scanLoans(
    program: Program,
    bodies: BodyList,
    known: LoanNodes,
    outside: Outside,
    selected: DemandIndex | null,
): LoanTable {
    design();
}
