/** [lld]
 * Owns: Selected type and grants for the present and absent cases
 * Excludes: Evaluation order
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { Request } from "./operands.js";

export class Fallback implements ImplicitlyCopyable {
    readonly choice: Coalesce;
    readonly request: Request;

    constructor(choice: Coalesce, request: Request) {
        design();
    }
}

export class Coalesce implements ImplicitlyCopyable {
    readonly test: ExpressionId;
    readonly present: ExpressionId;
    readonly fallback: Request;

    constructor(test: ExpressionId, present: ExpressionId, fallback: Request) {
        design();
    }
}

export class Presence implements ImplicitlyCopyable {
    readonly test: ExpressionId;
    readonly matched: TypeId;
    readonly known: boolean | null;

    constructor(test: ExpressionId, matched: TypeId, known: boolean | null) {
        design();
    }
}

export function presence(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    reports: mut<Reports>,
): Presence | null {
    design();
}

export function coalesce(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    request: Request,
    reports: mut<Reports>,
): Coalesce | null {
    design();
}
