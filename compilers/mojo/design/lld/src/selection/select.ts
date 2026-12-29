/** [lld]
 * Owns: Provider compatibility at the located demand.
 * Excludes: Calculating the selected callback or worker set.
 */

import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { OutputOrder } from "./exports.js";
import { FunctionLinks, type SuppliedLinks } from "./links.js";

export function selectLinks(program: Program, order: OutputOrder, supplied: SuppliedLinks): FunctionLinks | Refusal {
    design();
}
