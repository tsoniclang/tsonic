/** [lld]
 * Do not report a second arity error when the original application was not formed.
 * Owns: the complete ordered actuals of a use and the enclosing substitutions
 * for each obligation. The relation pass projects those predicates and calls
 * prove once. No ad hoc admission by kind of predicate or separate claim search.
 * Excludes: admission, supplier selection and structural capability checks.
 * Project the declaration's ordered checks from the complete Filled
 * substitution including the enclosing scope. Preserve them on the use
 * before alias expansion loses the declaration. This also covers a use
 * created by completing defaults, inference or constructor holes. Keep
 * a partial application open. Only a committed use publishes requests.
 * An unselected trial leaves no work, answer, diagnostic or demand edge.
 */
import { design } from "../../design.js";
import type { Subject } from "../../types/formation/bounds.js";
import { type TypeId, type TypeRange, type TypeList, Variable } from "../../types/rows/type-rows.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Environment } from "../../types/rows/environments.js";
import type { Types } from "../../types/formation/formation.js";
import type { SignatureFormation } from "../types/annotations.js";
import { Application } from "../inputs/kinds.js";

// [lld] Map constructor entries by declaration position. Preserve fixed inputs
// [lld] of a partially applied nominal and leave the other enclosing formals free.
export function tuple(
    types: mut<Types>,
    entries: TypeRange,
    argumentsList: TypeList,
    result: TypeId | null,
): Environment {
    design();
}

export class Filled implements ImplicitlyCopyable {
    readonly parameter: Variable;
    readonly actual: Subject;
    readonly scope: Environment | null;
    readonly enclosing: Environment | null;

    constructor(parameter: Variable, actual: Subject, scope: Environment | null, enclosing: Environment | null) {
        design();
    }

    static at(types: Types, scope: Environment, enclosing: Environment | null, slot: uint32): Filled {
        design();
    }
}

export function actualsOf(
    syntax: Syntax,
    application: Application,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    reports: mut<Reports>,
): TypeList | null {
    design();
}
