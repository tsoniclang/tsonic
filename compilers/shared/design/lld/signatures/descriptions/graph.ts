/** [lld]
 * Owns: bind and validate the public graph schema at the ast request
 * Must not: provide a private source file
 * Require RefinedType among the TypeAst alternatives. Bind its base
 * as a TypeReference in the same graph. Reject an absent arm, duplicate,
 * wrong field or unrelated reference declaration at graph validation.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { Headers } from "../contracts/completed.js";

export function bindGraph(bindings: mut<Bindings>, headers: Headers, reports: mut<Reports>): boolean {
    design();
}
