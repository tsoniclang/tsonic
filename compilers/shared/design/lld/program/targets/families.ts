/** [lld]
 * Use the retained type of a selected field, result, binding or expression to witness
 * the open form of a closed union or record, including inside an arrow. Descend matching lists, records, and the applications
 * of authored and library classes.
 * Read the projection and component rules of program/types/patterns.
 */
import { design } from "../../design.js";
import type { Origin } from "../../core/storage/origin.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { borrow, ImplicitlyCopyable, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./publication/select.js";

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
