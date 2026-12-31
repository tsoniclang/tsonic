/** [lld]
 * Owns: Every choice of the finite parameters of an open call, and the one common signature of the winners
 * Excludes: Ranking within one choice
 * Compose a matching result column from the exact type varied by
 * coverage. For base(k) this is the projection of K. Never reconstruct
 * K from a column of base results, even inside a composite result.
 * Repeated reads of K vary together. Two independent subjects do not.
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type mut, type owned } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { Coverage } from "../../signatures/contracts/scalar-calls.js";
import type { Types } from "../../types/formation/formation.js";
import { type TypeRow } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";
import type { TypedRows } from "../rows/body.js";
import { Selected } from "../rows/targets.js";
import { DeclaredCall } from "./calls.js";
import type { Overloads } from "../inference/overloads.js";
import type { Solution } from "./solutions.js";

export class Substitutions {
    parameters: IdList<TypeRow>;
    members: IdList<TypeRow>;

    constructor() {
        design();
    }

    collect(
        this: mut<Substitutions>,
        context: Context,
        rows: TypedRows,
        inputs: Solution,
        overloads: Overloads,
    ): boolean {
        design();
    }

    next(this: mut<Substitutions>, types: Types): boolean {
        design();
    }

    describe(context: Context): string {
        design();
    }

    refuse(context: Context, inputs: Solution, related: DeclarationId, tie: boolean, reports: mut<Reports>): void {
        design();
    }
}

export function compatible(first: Selected, other: Selected): boolean {
    design();
}

export function covered(
    context: mut<Context>,
    inputs: Solution,
    winners: List<DeclaredCall>,
    proof: owned<Coverage>,
    reports: mut<Reports>,
): DeclaredCall | null {
    design();
}
