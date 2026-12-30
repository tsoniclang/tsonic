/** [lld]
 * Owns: selection for an ordered binary operator after its operands are known.
 * Use the same scalar primitive or public static family for a direct expression
 * and for a slot obligation. Consult both operand classes, once per declaration.
 * Check the inferred arguments through prove. Reject a cycle. Select a unique
 * supplier before checking its output, origins, cleanup and failure obligations.
 * Excludes: any list of arithmetic bounds, parameter store or second claim resolver.
 */

import type { mut } from "../../platform/core.js";
import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { OperatorUse, type OperatorEvidence } from "../contracts/contracts.js";
import type { Headers } from "../contracts/completed.js";

export function selectOperator(
    bindings: Bindings,
    headers: mut<Headers>,
    use: OperatorUse,
    reports: mut<Reports>,
): OperatorEvidence | null {
    design();
}
