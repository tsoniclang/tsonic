/** [lld]
 * Owns: Whether a closed type holds a loan, its numbered loan positions, field positions and hooks that can reach a
 *   loan
 * Excludes: Active loans at a point
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import { type LoanPath, ResultBinding } from "../../types/rows/origins.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Layouts } from "../types/layouts.js";
import { LoanPosition } from "../../verify/state/evidence.js";

class Positions {
    readonly work: uint32;

    constructor(bindings: Bindings, headers: Headers, type: TypeId, paths: owned<List<LoanPath>>) {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32, layouts: Layouts): LoanPosition {
        design();
    }

    open(position: uint32): boolean {
        design();
    }

    leads(position: uint32, result: Positions, target: uint32): boolean {
        design();
    }

    field(position: uint32, depth: uint32): uint32 {
        design();
    }

    copyBinding(reports: mut<Reports>, site: Span): ResultBinding | null {
        design();
    }

    result(binding: ResultBinding, row: uint32): uint32 {
        design();
    }

    selects(position: uint32, binding: ResultBinding, row: uint32): boolean {
        design();
    }
}

export class Loans {
    constructor() {
        design();
    }

    include(
        this: mut<Loans>,
        bindings: Bindings,
        headers: Headers,
        type: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    count(type: TypeId): uint32 {
        design();
    }

    open(type: TypeId): boolean {
        design();
    }

    at(type: TypeId): borrow<Positions, this> {
        design();
    }
}
