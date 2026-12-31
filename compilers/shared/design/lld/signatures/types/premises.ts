/** [lld]
 * Form declaration and trial assumptions in the type scope of the subject.
 * Leave branch selection and the use of these facts to their consumers.
 */
import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Scope, ScopeId, Assumption } from "../../types/formation/bounds.js";
import type { Types } from "../../types/formation/formation.js";

/** [lld]
 * At a declaration the written facts already belong to its own formals.
 * Add only unconditional reverse equalities to a child. In a trial put the
 * projected premises and their reverse equalities in that child. A trial
 * cannot change a declaration's layout or publish caller obligations.
 */
export class Premises {
    constructor(scope: Scope, trial: boolean) {
        design();
    }

    add(
        this: mut<Premises>,
        types: mut<Types>,
        formal: TypeId,
        fact: Assumption,
        syntax: Syntax,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    finish(this: mut<Premises>, types: mut<Types>): ScopeId | null {
        design();
    }
}
