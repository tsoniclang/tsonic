/** [lld] One struct for each class, record and union of a declaration, with the parameters of its source and no others. */
import { design } from "../../../design.js";
import type { uint32 } from "@platform/core";
import type { IdList } from "@base/identity/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

export class Generics {
    /** [lld] The first closed application of a declaration is the one whose fields the struct is written from. An open application has the same. */
    constructor(program: Program, source: Definitions) {
        design();
    }
    /** [lld] The type whose struct is written for this one. */
    first(type: TypeId): TypeId {
        design();
    }
    /** [lld] Whether the struct has parameters. */
    applied(type: TypeId): boolean {
        design();
    }
    /** [lld] The parameters of the declaration, in its order, as they stand in its own fields. */
    parameters(type: TypeId): IdList<TypeRow> {
        design();
    }
    /** [lld] What a use of the struct gives for each parameter. For a union or a record the shared family finds it in the alternatives or fields. A type that no parameter list fits has a struct of its own without parameters. */
    argument(type: TypeId, position: uint32): TypeId {
        design();
    }
    /** [lld] The alternative of the struct that holds this alternative of an application. Null if the declaration does not decide it. */
    image(to: TypeId, from: TypeId, member: TypeId): TypeId | null {
        design();
    }
    tag(union: TypeId, member: TypeId): uint32 {
        design();
    }
    /** [lld] Whether the objects own a value of this parameter, found through the declared fields. An Id<T> owns none. */
    holds(type: TypeId, position: uint32): boolean {
        design();
    }
}
