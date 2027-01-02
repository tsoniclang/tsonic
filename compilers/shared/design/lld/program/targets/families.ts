/** [lld]
 * Use the retained type of a selected field, result, binding or expression to witness
 * the open form of a closed union or record, including inside an arrow. Descend matching lists, records, and the applications
 * of authored and library classes.
 * Connect each checked open source, its invertible images and the checked
 * template of its unambiguous alias. Choose a pattern that projects every
 * member of that component, including its open sources. Prefer a declared
 * template among equally general patterns, then declaration order. The
 * number or order of checked applications never chooses a pattern.
 * Use one order of independent formals for the whole family. The same
 * argument can fill several independent positions in another source.
 * Include an existing non-null union if both sides have that projection.
 * Prefer the exact member even if another member has the same nominal head.
 * Match varying nominal arms by unique declaration and an
 * optional payload by the complement of absence. Never pair arms by ordinal.
 * Keep an ambiguous, missing, flattened or collapsed correspondence separate.
 */
import { design } from "../../design.js";
import type { Origin } from "../../core/storage/origin.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { borrow, ImplicitlyCopyable, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { Types } from "../../types/formation/formation.js";
import type { AliasUse, TypeId } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./publication/select.js";

/** [lld]
 * A nominal arm is found by its declaration. In X | null the one other arm is found by the absence arm if one of the two
 * is a variable or both have the same kind, such as { value: T } | null and T[] | null. The caller compares the contents.
 */
export function arm(types: Types, union: TypeId, source: TypeId): TypeId | null {
    design();
}

/** [lld] Give each open or closed union and record the position of its open form plus one, or zero without a witness. */
export function families(program: Program, selected: Selection): Uint32Vector {
    design();
}

/** [lld] The open identity and spelling of one written parameter. */
export class ShapeParameter implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly name: string | null;
    constructor(type: TypeId, name: owned<string | null>) {
        design();
    }
}

/** [lld]
 * The use of an alias that names a generic union or record. Only an application that AliasUses
 * keeps without a conflict supplies a name. Otherwise the type keeps its open form without the
 * name of an author.
 */
export function declared(types: Types, source: TypeId): AliasUse | null {
    design();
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
export class SharedShape {
    /** [lld] Use source to match selected images and pattern to declare the generic payload in the binder's variables. */
    readonly source: TypeId;
    readonly pattern: TypeId;
    readonly name: string | null;
    /** [lld] The place of the alias that supplies the name. The definition belongs to that module. */
    readonly origin: Origin | null;
    readonly parameters: List<ShapeParameter>;
    private readonly types: borrow<Types, program>;
    constructor(program: Program, source: TypeId) {
        design();
    }
    argument(image: TypeId, position: uint32): TypeId | null {
        design();
    }
}
