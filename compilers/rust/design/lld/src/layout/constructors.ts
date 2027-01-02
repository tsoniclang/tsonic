/** [lld] Index the selected local class declarations by their nominal identity.
 * At selected type and routine arguments retain the nominal constructor template
 * and the ordered positions of its bound entries. Put captured arguments on the
 * witness, never in the key of the implementation. Distinguish permutations.
 * Each arity declares a single native family trait.
 */
import { design } from "../../design.js";
import type { IdList } from "@base/identity/list";
import type { borrow, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { ClassType, TypeId, TypeRow } from "@types/rows/type-rows";

export class Constructors {
    heads(): borrow<IdList<TypeRow>, this> {
        design();
    }

    arities(): borrow<IdList<TypeRow>, this> {
        design();
    }

    constructor(program: Program, selected: Selection, types: IdList<TypeRow>) {
        design();
    }
    owner(shape: ClassType): TypeId | null {
        design();
    }
    marker(id: TypeId): TypeId | null {
        design();
    }
    domain(count: uint32): uint32 {
        design();
    }
}
