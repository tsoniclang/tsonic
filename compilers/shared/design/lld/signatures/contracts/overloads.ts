/** [lld]
 * A cursor may own all its state. If it carries loans, each one must
 * be shared and come from the source. Index and dereference results still
 * require a receiver origin. The cursor itself is an owned result.
 * A binary requirement has two ordinary read operands, including the interface
 * subject. A class supplies a public static method at one operand. Check the
 * result only after selection. Access and iteration requirements use receivers.
 * Data and work: Rename binder domains, detect duplicates and validate operator slots
 * Retain the matching read declaration of each mutable projection in the same binder order.
 * Excludes: ranking candidates
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type Reports } from "../../diagnostics/reports.js";
import { Types } from "../../types/formation/formation.js";
import { SignatureFormation } from "../types/annotations.js";

// A private constructor of a displaced class only suppresses implicit construction.
// Its signature participates in overload checks on the targets selecting the class.
export function checkOverloads(
    bindings: Bindings,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    reports: mut<Reports>,
): boolean {
    design();
}
