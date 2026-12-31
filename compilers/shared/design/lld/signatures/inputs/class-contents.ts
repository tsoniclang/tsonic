/** [lld]
 * Owns: Validation of the visible fields and hidden storage of a library class
 * after field types have been assigned. Use the declared class rule and
 * field annotations. Count every owner parameter used in a field type,
 * including a callable result. Require each remaining type parameter to
 * have one storage description. Reject duplicate, visible or static slots.
 * Excludes: Reading class categories and deciding the origins of a loan.
 */
import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { mut } from "../../platform/core.js";
import type { Types } from "../../types/formation/formation.js";
import type { Annotations } from "./type-syntax.js";

/** [lld] Check each declared class once. Check copyability and field facts before recording hidden storage. */
export function checkContents(
    bindings: Bindings,
    types: mut<Types>,
    annotations: Annotations,
    reports: mut<Reports>,
): boolean {
    design();
}
