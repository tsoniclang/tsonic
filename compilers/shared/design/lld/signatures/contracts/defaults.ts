/** [lld]
 * Data and work: The default of each type parameter once, formed in its declaration, and which names it can use
 * Excludes: which arguments a use has written, circles
 */

import { design } from "../../design.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { TypeStep } from "../../names/resolution/type-order.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Types } from "../../types/formation/formation.js";
import type { SignatureFormation } from "../types/annotations.js";

export function expectDefaults(bindings: Bindings, order: List<TypeStep>, types: mut<Types>): void {
    design();
}

export function formDefaults(
    bindings: Bindings,
    id: DeclarationId,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    reports: mut<Reports>,
): boolean {
    design();
}
