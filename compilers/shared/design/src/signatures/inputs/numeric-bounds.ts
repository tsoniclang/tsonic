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
