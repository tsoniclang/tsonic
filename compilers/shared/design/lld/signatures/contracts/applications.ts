/** [lld]
 * Owns: forming the operands of each declaration obligation after substitution.
 * Form the full environment including defaults before preparing dependent subjects.
 * Keep representation checks, the structural parts of thread requirements and their
 * trial marks. Leave admission to the proof pass. No operator or shape pass follows.
 * Excludes: collecting claims, selecting an overload or choosing a supplier.
 */

import type { Subject } from "../../types/formation/bounds.js";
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
    actual: Subject,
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
