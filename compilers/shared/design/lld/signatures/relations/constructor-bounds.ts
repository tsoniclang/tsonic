/** [lld]
 * Normalize an argument when a written application demands evidence for it.
 * Preserve the lexical scope of that use through reduction. An unresolved
 * application remains open, including at an unselected alias result.
 * Owns: proof of a constructor domain and of the result promised for every input.
 * Introduce fresh variables of all entry kinds at once. Fix outer parameters.
 * For each tuple admitted by the expected domain, prove the supplier accepts
 * the tuple, reversing direction again for nested constructor parameters. Then
 * prove the promised predicate of the applied result. Instantiate only at that
 * head. Do not use the conclusion to establish a premise. Different tuples may
 * prove different alternatives. For a constructor static call require the same
 * declaration, specialization, signature and obligations for every tuple. Record
 * the obligation only for such calls and propagate through forwarding uses.
 * Excludes: syntax recognition, sampling a finite subset or guessing an inverse
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypeId, Variable } from "../../types/rows/type-rows.js";
import type { Filled } from "../contracts/applications.js";
import type { Headers } from "../contracts/completed.js";
import { Application, ConstructorUse } from "../inputs/kinds.js";

export class GivenConstructor implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly parameter: Variable;

    constructor(type: TypeId, parameter: Variable) {
        design();
    }
}

export function takesAll(
    bindings: Bindings,
    headers: mut<Headers>,
    use: GivenConstructor,
    site: NodeId,
    reports: mut<Reports>,
): boolean {
    design();
}

export function uniformSupplier(
    bindings: Bindings,
    headers: mut<Headers>,
    use: GivenConstructor,
    member: NodeId,
    reports: mut<Reports>,
): NodeId | null {
    design();
}

// [lld] Check one completed argument of a written application or a call.
// [lld] Report at its origin. False stops the traversal.
export function checkArgument(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: NodeId,
    reports: mut<Reports>,
): boolean {
    design();
}

// [lld] Check a written application once after completing its omitted arguments.
// [lld] Use the actual argument site, or the application for an omitted argument.
export function checkApplications(
    bindings: Bindings,
    headers: mut<Headers>,
    applications: List<Application | ConstructorUse>,
    reports: mut<Reports>,
): boolean {
    design();
}
