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
import type { Headers } from "./completed.js";
import type { Span } from "../../source/span.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { CheckApplication, Request, Environment } from "../../types/rows/environments.js";
import type { Types } from "../../types/formation/formation.js";
import type { SignatureFormation } from "../types/annotations.js";
import { Application } from "../inputs/kinds.js";

export class Actuals implements ImplicitlyCopyable {
    readonly enclosing: Environment | null;
    readonly callable: Environment | null;

    constructor(enclosing: Environment | null, callable: Environment | null) {
        design();
    }

    project(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        design();
    }

    /** [lld] Substitute the inputs and retain the call even when it has an answer. */
    projectCheck(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        design();
    }

    application(owner: DeclarationId, receiver: TypeId | null, site: Span): CheckApplication {
        design();
    }

    /** [lld] Close each caller's arguments at the same time as the checked inputs. */
    checkPath(
        headers: mut<Headers>,
        use: Request,
        application: CheckApplication,
        reports: mut<Reports>,
    ): uint32 | null {
        design();
    }

    checks(
        headers: mut<Headers>,
        application: CheckApplication,
        consumer: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}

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
