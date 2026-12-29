/** [lld]
 * Data and work: Validate applications under the required claims and thread bounds
 * Substitute the constrained type and both arguments before testing the obligation. An open
 * parameter can pass on its exact requirement. For a finite set prove the same relation for
 * each member, substituting that member at every occurrence of the binder. An unresolved
 * formal never permits a search for classes that could satisfy it.
 * Excludes: collecting claims or selecting an overload. Completed headers check operator and shape requirements.
 */

import type { Bindings } from "../../names/resolution/scopes.js";
import { design } from "../../design.js";
import { type TypeId, type TypeList, Variable } from "../../types/rows/type-rows.js";
import { type Contracts } from "./contracts.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { ThreadBounds, ThreadClaim } from "../types/threads.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type List } from "../../platform/list.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type Environment } from "../../types/rows/environments.js";
import type { Types } from "../../types/formation/formation.js";
import type { SignatureFormation } from "../types/annotations.js";
import { Application } from "../inputs/kinds.js";

export class ThreadInput implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly site: Span;

    constructor(type: TypeId, site: Span) {
        design();
    }
}

export class Filled implements ImplicitlyCopyable {
    readonly parameter: Variable;
    readonly actual: TypeId;
    readonly scope: Environment | null;
    readonly enclosing: Environment | null;

    constructor(parameter: Variable, actual: TypeId, scope: Environment | null, enclosing: Environment | null) {
        design();
    }

    static at(types: Types, scope: Environment, enclosing: Environment | null, slot: uint32): Filled {
        design();
    }
}

export function permitsThreads(
    bounds: ThreadBounds,
    parameter: Variable,
    input: ThreadInput,
    claims: mut<List<ThreadClaim>>,
    reports: mut<Reports>,
): boolean {
    design();
}

export function permitsValue(
    types: Types,
    parameter: Variable,
    actual: TypeId,
    reports: mut<Reports>,
    site: Span,
): boolean {
    design();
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

export class Applications {
    constructor(bindings: Bindings, claims: Contracts, found: mut<List<ThreadClaim>>) {
        design();
    }

    check(
        this: mut<Applications>,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        first: uint32,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
