import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";
import type { Dependence } from "@program/targets/parameters/dependence";
import { design } from "../../design.js";

/** [lld] A field whose native form cannot be written with the parameters of its class: an atomic word, a fixed array, T | null, F<T>. Its type parameter stands after the policies under the name of the field. */
export class ExtraParameter implements ImplicitlyCopyable {
    readonly field: uint32;
    readonly name: string;
    constructor(field: uint32, name: owned<string>) {
        design();
    }
}

/** [lld] The one native declaration of a generic class, record or union. */
export class GenericForm {
    readonly declaration: uint32;
    /** [lld] The chosen name, unique in its namespace. */
    stem: string;
    /** [lld] The module that owns the source declaration. */
    readonly home: uint32;
    /** [lld] The names of the source in the style of C#: K, V. Renamed only on a collision with an emitted value name. */
    readonly names: string[];
    /** [lld] The positions with a policy parameter KItems, in rising order. */
    policies: Set<uint32>;
    readonly extras: ExtraParameter[];
    constructor(declaration: uint32, home: uint32, names: owned<string[]>, extras: owned<ExtraParameter[]>) {
        design();
    }
    /** [lld] <K, V, KItems, VItems, TWord> */
    parameters(): string {
        design();
    }
    /** [lld] where KItems : struct, Items<K>, HashWork<K> */
    constraints(works: Works): string {
        design();
    }
}

/** [lld]
 * Every generic declaration of the program, selected before the closed layouts. Policies are a fixpoint:
 * a position has one if a field stores the value in a block, if a written body ends, copies or compares
 * it, or if it goes to a declaration with a policy at that position. Placement, loan cells, interior
 * words and storage names join over all applications of one declaration.
 */
export class Generics {
    constructor(program: Program, selected: Selection, definitions: Definitions, dependence: Dependence) {
        design();
    }
    /** [lld] The form that a closed or open application uses. Null for a type without parameters. */
    form(program: Program, type: TypeId): borrow<GenericForm | null, this> {
        design();
    }
    /** [lld] The policies of the own parameters of a function. */
    policy(routine: uint32, position: uint32): boolean {
        design();
    }
}

/** [lld] The functions that a type chooses between, each with one interface: interface HashWork<T> { static abstract uint Hash(in T key); } A closed type has one policy struct in the whole program, which implements Items and the works that the program asks of this type. */
export class Works {
    constructor(program: Program, dependence: Dependence) {
        design();
    }
}
