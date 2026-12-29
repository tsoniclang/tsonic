/** [lld]
 * Responsibility: Walk the typed range of a request, excluding nested operands, and check the free locals
 */

import { design } from "../../design.js";
import { type Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { TypedRows } from "../rows/body.js";
import { type ExpressionId } from "../rows/expressions.js";

export const runningValue = "It uses a value that is known only when the program runs.";

export class Range {
    readonly first: uint32;
    readonly end: uint32;

    constructor(rows: TypedRows, first: uint32, end: uint32) {
        design();
    }

    next(position: uint32): uint32 {
        design();
    }

    eligible(syntax: Syntax, rows: TypedRows, request: ExpressionId, reports: mut<Reports>): boolean {
        design();
    }
}

export function operandRows(rows: TypedRows, request: ExpressionId): Uint32Vector {
    design();
}
