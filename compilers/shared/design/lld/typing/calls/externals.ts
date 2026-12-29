/** [lld]
 * Owns: `unsafe(() => …)`, and what a contract says about the inputs of a call
 * Apply UNSAFE01 to an unacknowledged residual premise even when the reader
 * supplied no wording. An acknowledgement covers only the chosen operation.
 * An unavailable operation remains LINK10 with or without acknowledgement.
 * Excludes: Choosing the overload
 */

import { design } from "../../design.js";
import type { IdList } from "../../base/identity/list.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type AllowedValue } from "../../source/facts.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Value } from "../rows/known.js";
import type { TypedRows } from "../rows/body.js";
import { Invocation } from "./calls.js";
import type { Context } from "../context/context.js";
import type { DirectCall, TypedExpression } from "../rows/expressions.js";
import type { Selected } from "../rows/targets.js";

export function written(bindings: Bindings, whole: Invocation): NodeId | null {
    design();
}

export function acknowledged(context: Context, whole: Invocation, reports: mut<Reports>): Invocation | NodeId | null {
    design();
}

export function refused(syntax: Syntax, call: NodeId, whole: Span): Finding {
    design();
}

export function refusedValue(context: Context, target: Selected, site: Span): Finding | null {
    design();
}

export function allows(allowed: AllowedValue | null, value: Value): boolean {
    design();
}

export class ExternalUse implements ImplicitlyCopyable {
    constructor(target: Selected, invocation: Invocation) {
        design();
    }

    permitted(context: Context, rows: TypedRows, inputs: IdList<TypedExpression>, reports: mut<Reports>): boolean {
        design();
    }
}

export function performed(
    context: mut<Context>,
    rows: mut<TypedRows>,
    call: DirectCall,
    site: Span,
    reports: mut<Reports>,
): boolean {
    design();
}
