/** [lld]
 * Owns: the arrow of an `ast` parameter, from the typed expression to rows
 * Must not: run or lower the arrow
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type owned } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type QuotationId, type Quotations } from "../../types/formation/quotations.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedBody } from "../rows/body.js";
import type { Context } from "../context/context.js";

export const outsideName =
    "The code of an arrow for an ast parameter knows only the parameters of the arrow. Pass the value as an input of the function.";

export class CheckedArrow {
    readonly type: TypeId;
    readonly body: TypedBody;

    constructor(type: TypeId, body: owned<TypedBody>) {
        design();
    }
}

export function quotation(
    context: Context,
    arrow: CheckedArrow,
    place: NodeId,
    output: mut<Quotations>,
    reports: mut<Reports>,
): QuotationId | null {
    design();
}
