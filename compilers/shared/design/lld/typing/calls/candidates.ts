/** [lld]
 * Owns: Compare the applicable candidates and explain a failure
 * If no candidate applies, prefer the failed premise of a signature
 * matching every operand to a different overload's parameter mismatch.
 * Reject a trial with any finding regardless of its argument grades.
 * Excludes: Checking a body
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { TypedRows } from "../rows/body.js";
import type { DeclaredCall } from "./calls.js";
import { PartialCall } from "../inputs/callee.js";
import type { Context } from "../context/context.js";
import { type Overloads } from "../inference/overloads.js";
import type { Solution } from "./solutions.js";

export function only(
    context: mut<Context>,
    rows: mut<TypedRows>,
    inputs: Solution,
    call: PartialCall,
    reports: mut<Reports>,
): PartialCall {
    design();
}

export function choose(
    context: mut<Context>,
    rows: mut<TypedRows>,
    inputs: mut<Solution>,
    overloads: Overloads,
    reports: mut<Reports>,
): DeclaredCall | PartialCall | null {
    design();
}
