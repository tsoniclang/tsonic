/** [lld]
 * Use the retained type of a selected field, result, binding or expression to witness
 * the open form of a closed union. Descend matching lists and nominal applications.
 * Count a source and closed type pair once. Prefer the witnessed source with the
 * most distinct images and break ties by source position. A family must share a
 * single actual source, never just a sequence of pairwise similarities.
 * Include an existing non-null union if both sides have that projection.
 * Prefer the exact member even if another member has the same nominal head.
 * Match varying nominal arms by unique declaration and an
 * optional payload by the complement of absence. Never pair arms by ordinal.
 * Keep an ambiguous, missing, flattened or collapsed correspondence separate.
 */
import { design } from "../../design.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./control/select.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";

export function arm(types: Types, union: TypeId, source: TypeId): TypeId | null {
    design();
}
export function unions(program: Program, selected: Selection): Uint32Vector {
    design();
}

import type { List } from "../../platform/list.js";
import type { borrow, ImplicitlyCopyable, uint32 } from "../../platform/core.js";

/** [lld] The open identity and spelling of one written parameter. */
export class UnionParameter implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly name: string | null;
    constructor(type: TypeId, name: string | null) {
        design();
    }
}

/** [lld]
 * Prefer a retained author's alias application if its complete parameter
 * list is recoverable from every occurrence. Otherwise use the used open
 * variables of the definition in declaration order. Do not fabricate
 * an alias or one parameter per arm. If their correspondence is missing
 * return null for the argument so the writer can keep a concrete form.
 *
 * Project a closed image or an open reference through the same unique
 * arms used by the definition proof, then through matching nominal or
 * list positions. Require every repeated occurrence to agree and
 * every fixed position to remain fixed. Respect parameter identity
 * even when two actuals are identical. A missing variable, an unsupported
 * operation or an ambiguous arm grants no authority to infer an argument.
 */
export class SharedUnion {
    private readonly types: borrow<Types, program>;
    /** [lld] Use source to match selected images and pattern to declare the generic payload in the binder's variables. */
    readonly source: TypeId;
    readonly pattern: TypeId;
    readonly name: string | null;
    readonly parameters: List<UnionParameter>;
    constructor(program: Program, source: TypeId) {
        design();
    }
    argument(image: TypeId, position: uint32): TypeId | null {
        design();
    }
}

/** [lld]
 * Choose the payload stem once in shared. Leave absence, borrowing, target
 * spelling and scope collisions to the writer. Prefer the author's alias,
 * including its open declaration. Otherwise use a declared superset missing
 * one or two arms, preferring fewer omissions, then declaration source order.
 * Compare exact payload identities, ignoring absence. Name the omitted arms
 * after Without. For at most three arms join their names with Or.
 * For a larger union use the routine and the noun at its earliest source
 * place by logical module and offset. For a field use its declaring type
 * and field. Index places once, independently of selection order.
 */
export class UnionNames {
    constructor(program: Program, selected: Selection) {
        design();
    }
    name(program: Program, selected: Selection, sources: Uint32Vector, type: TypeId): string {
        design();
    }
}
