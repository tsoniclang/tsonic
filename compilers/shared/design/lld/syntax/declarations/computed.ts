/** [lld]
 * Owns: one arrow from a text, with the names of its type parameters, up to the end of the text
 * Quoted parameter lists introduce ordinary parameters without an output modifier.
 * Must not: know the types of `F`
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type owned } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { UnitSource } from "../../source/project.js";
import { ParsedFile } from "../events/file.js";

export function parseComputed(unit: owned<UnitSource>, around: List<string>, reports: mut<Reports>): ParsedFile | null {
    design();
}
