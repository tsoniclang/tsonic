/** [lld]
 * Owns: Applicability of operator requirements and of the bounds of inferred method arguments
 * Check inferred static operator arguments with the same value, thread, interface, shape
 * and operator requirements as other applications. Use this proof at class declarations,
 * at applications of a bound and when closing a template. Resolve nested operator requirements
 * on a finite work list. A candidate cannot use the operation it is proving as evidence.
 * Discard the thread claims of unsuccessful candidates. Require exactly one applicable
 * candidate before checking its result against the promise.
 * Excludes: Forming declarations and ranking ordinary function calls
 */

import { design } from "../../design.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { NumericOperator } from "../../syntax/tokens/operators.js";
import type { OperatorBound } from "../../types/formation/bounds.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { OperatorEvidence } from "../contracts/contracts.js";
import type { Headers } from "../contracts/completed.js";
import { Application, type ConstructorUse } from "../inputs/kinds.js";
import type { mut } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { Filled } from "../contracts/applications.js";

export function checkOperators(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    design();
}

export function unmet(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: Span,
    reports: mut<Reports>,
): DiagnosticCode | null {
    design();
}

export function missingOperator(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: Span,
    reports: mut<Reports>,
): NodeId | null {
    design();
}

export function selectOperator(
    bindings: Bindings,
    headers: mut<Headers>,
    operator: NumericOperator,
    left: TypeId,
    right: TypeId,
    site: Span,
    reports: mut<Reports>,
): OperatorEvidence | null {
    design();
}

export function missingBound(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: Span,
    reports: mut<Reports>,
): NodeId | null {
    design();
}

export function checkWrittenBounds(
    bindings: Bindings,
    headers: mut<Headers>,
    applications: List<Application | ConstructorUse>,
    reports: mut<Reports>,
): boolean {
    design();
}
