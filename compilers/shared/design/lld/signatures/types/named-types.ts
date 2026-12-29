/** [lld]
 * Data and work: Constructor arguments, built-in and declared type applications from a resolved head
 * Excludes: scheduling annotation ranges
 */

import { design } from "../../design.js";
import { type TypeId, type TypeList } from "../../types/rows/type-rows.js";
import { type mut } from "../../platform/core.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Types } from "../../types/formation/formation.js";
import { Kinds } from "../inputs/kinds.js";
import { Substitutions } from "../../types/relations/substitution.js";
import { Annotations } from "../inputs/type-syntax.js";

export class NamedTypes {
    constructor(
        bindings: Bindings,
        annotations: Annotations,
        kinds: Kinds,
        substitutions: mut<Substitutions>,
        items: mut<TypeList>,
    ) {
        design();
    }

    named(
        this: mut<NamedTypes>,
        node: NodeId,
        types: mut<Types>,
        directInput: boolean,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }
}
