/** [lld]
 * The fields of every class and record, filled once. A closed type has the rows of shared. A type with parameters has those
 * of the first closed application of its declaration, with the declared types. A record with parameters has the types that it names.
 */
import { design } from "../../../design.js";
import type { uint32 } from "@platform/core";
import type { Field } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { TypeId } from "@types/rows/type-rows";
import type { Generics } from "./classes.js";

export class Fields {
    constructor(program: Program, source: Definitions, generics: Generics) {
        design();
    }
    has(type: TypeId): boolean {
        design();
    }
    /** [lld] Zero for a type without fields. */
    count(type: TypeId): uint32 {
        design();
    }
    at(type: TypeId, position: uint32): Field {
        design();
    }
    /** [lld] The type of the field inside the struct, in the parameters of its declaration. Row<string, int32> and Row<K, V> give the same one. */
    declared(type: TypeId, position: uint32): TypeId {
        design();
    }
}
