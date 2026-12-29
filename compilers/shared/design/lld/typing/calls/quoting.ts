/** [lld]
 * Owns: which arguments of a call are arrows for `ast` parameters, and what the types that they write say about the
 *   type arguments
 * Must not: decide by the body of the arrow
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Quotes } from "../../types/formation/quotations.js";
import type { TypedRows } from "../rows/body.js";
import { type Invocation, type Selection } from "./calls.js";
import type { Context } from "../context/context.js";
import { Destination } from "../places/findings.js";
import type { Selected } from "../rows/targets.js";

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
