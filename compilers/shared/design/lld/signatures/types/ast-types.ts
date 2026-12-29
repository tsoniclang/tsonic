/** [lld]
 * Owns: which types lead to an AST (section 7)
 * Must not: look at the body of a function
 */

import { design } from "../../design.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { mut } from "../../platform/core.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Annotations } from "../inputs/type-syntax.js";

export class AstTypes {
    constructor() {
        design();
    }

    leads(this: mut<AstTypes>, bindings: Bindings, types: Types, annotations: Annotations, type: TypeId): boolean {
        design();
    }
}
