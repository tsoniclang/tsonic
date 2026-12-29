/** [lld]
 * Data and work: Mark scalar parameters, Plain parameters and independent operator results
 * before forming loan layouts. A short operator bound names its own parameter as result.
 * Follow parentheses, aliases and their defaults to the result parameter. Do not descend
 * into the arguments of a constructed result. Neither input gains a loan restriction by
 * being an operand.
 * Excludes: reporting a union that is no such bound
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { TypeStep } from "../../names/resolution/type-order.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Types } from "../../types/formation/formation.js";

export function declareNumbers(
    bindings: Bindings,
    order: List<TypeStep>,
    types: mut<Types>,
    reports: mut<Reports>,
): boolean {
    design();
}
