/** [lld]
 * Owns: the contract of one application, from that of the declaration and the types that are given
 * Excludes: the statements
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type RulesId } from "../../source/external.js";
import type { Span } from "../../source/span.js";
import type { Environment } from "../../types/rows/environments.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";

export class Actuals implements ImplicitlyCopyable {
    readonly enclosing: Environment | null;
    readonly callable: Environment | null;

    constructor(enclosing: Environment | null, callable: Environment | null) {
        design();
    }

    project(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        design();
    }
}

export class AppliedOperation implements ImplicitlyCopyable {
    readonly rules: RulesId;
    readonly receiver: PassingMode | null;
    readonly signature: TypeId;
    readonly actuals: Actuals;

    constructor(rules: RulesId, receiver: PassingMode | null, signature: TypeId, actuals: Actuals) {
        design();
    }
}

export function appliedRules(
    bindings: Bindings,
    headers: mut<Headers>,
    operation: AppliedOperation,
    site: Span,
    reports: mut<Reports>,
): RulesId | null {
    design();
}
