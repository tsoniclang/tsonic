/** [lld]
 * Owns: direct arrows, named quotations and forwarded inputs at an ast parameter. Check each declaration
 * at its source against the annotated function type, including unused declarations. Reuse its checked tree.
 * A declared function type contributes inference evidence. A runtime function value cannot supply an arrow.
 * Must not: decide by the body of the arrow
 */

import type { Syntax } from "../../syntax/tree/tree.js";
import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Quotes } from "../../types/rows/type-rows.js";
import type { QuotationId, QuoteRef } from "../../types/formation/quotations.js";
import type { TypedRows } from "../rows/body.js";
import { type Invocation, type Selection } from "./calls.js";
import type { Context } from "../context/context.js";
import { Destination } from "../places/findings.js";
import type { Selected } from "../rows/targets.js";

export class NamedQuote implements ImplicitlyCopyable {
    readonly declaration: NodeId;
    readonly type: TypeId;
    readonly source: QuoteRef;

    readonly place: NodeId;
    constructor(declaration: NodeId, type: TypeId, source: QuoteRef, place: NodeId) {
        design();
    }
}

export function namedQuote(context: Context, node: NodeId): NamedQuote | null {
    design();
}

/** [lld] A direct arrow at an input or an initializer must be synchronous with one expression. */
export function requireArrow(syntax: Syntax, node: NodeId, declared: NodeId, reports: mut<Reports>): boolean {
    design();
}

export function writtenQuote(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    input: Destination,
    reports: mut<Reports>,
): QuotationId | null {
    design();
}

export function quotedNode(bindings: Bindings, id: DeclarationId, index: uint32): NodeId {
    design();
}

export function quoting(
    context: Context,
    rows: TypedRows,
    call: Invocation,
    target: Selection,
    reports: mut<Reports>,
): Invocation | null {
    design();
}

export function quotedInput(
    context: mut<Context>,
    target: Selected,
    index: uint32,
    call: NodeId,
    reports: mut<Reports>,
): Destination | null {
    design();
}

export function takeQuotes(
    context: mut<Context>,
    rows: mut<TypedRows>,
    target: Selected,
    call: Invocation,
    reports: mut<Reports>,
): Quotes | null {
    design();
}
