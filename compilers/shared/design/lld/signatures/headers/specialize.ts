/** [lld]
 * Owns: Bind owner and callable arguments and project a published header
 * Excludes: Choosing the actuals
 * Substitute actuals and enclosing binders before proving obligations. Demand reductions in the use
 * scope. Publish a concrete specialization only after dependencies finish and storage, ownership and
 * origin requirements hold.
 */

import type { Actuals } from "../contracts/applications.js";
import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { ImplicitlyCopyable, mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Environment } from "../../types/rows/environments.js";
import { type TypeId, type TypeList, type TypeRange } from "../../types/rows/type-rows.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Headers } from "../contracts/completed.js";
import { CallableHeader } from "../types/publication.js";

export class Specialization implements ImplicitlyCopyable {
    readonly enclosing: Environment | null;
    readonly callable: Environment | null;
    readonly locals: Environment | null;

    constructor(enclosing: Environment | null, callable: Environment | null, locals: Environment | null) {
        design();
    }

    scope(): Actuals {
        design();
    }

    actuals(): TypeRange {
        design();
    }

    project(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        design();
    }

    /** [lld] Substitute the inputs of a selected check but keep the call itself
     * even when the ordinary substitution of that term would return a cached value.
     */
    projectCheck(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        design();
    }

    /** [lld] Commit required calls for this use only. A partial application
     * keeps its remaining binders. Forward open operands with their lexical owner. */
    checks(
        headers: mut<Headers>,
        owner: DeclarationId,
        consumer: DeclarationId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    signature(
        bindings: Bindings,
        headers: mut<Headers>,
        template: CallableHeader,
        site: Span,
        reports: mut<Reports>,
    ): CallableHeader | null {
        design();
    }
}

export class Application implements ImplicitlyCopyable {
    constructor(declaration: DeclarationId, owner: TypeId | null) {
        design();
    }

    bind(headers: mut<Headers>, argumentsList: TypeList, site: Span, reports: mut<Reports>): Specialization | null {
        design();
    }
}
