/** [lld]
 * Owns: reading the operations, function types, interfaces and releases of a program for the edges and uses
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
