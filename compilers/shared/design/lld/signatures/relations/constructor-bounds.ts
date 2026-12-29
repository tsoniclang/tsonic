/** [lld]
 * Owns: whether a type constructor accepts what `typefn<[…]>` permits, and whether an argument of `F<X>` fulfils its
 *   entry
 * Excludes: what a bound is, which is in `signatures/inputs/kinds` and `signatures/contracts/contracts`
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypeId, Variable } from "../../types/rows/type-rows.js";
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

export function checkConstructors(
    bindings: Bindings,
    headers: mut<Headers>,
    applications: List<Application | ConstructorUse>,
    reports: mut<Reports>,
): boolean {
    design();
}
