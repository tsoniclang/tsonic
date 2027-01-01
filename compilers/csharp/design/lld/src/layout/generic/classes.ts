import { design } from "../../design.js";
import { type Routines } from "./routines.js";
import { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";
import { type TypeId } from "@types/rows/type-rows";
import { Policies } from "./policies.js";
import { NativeParameter } from "../scopes.js";

/** [lld] A field whose native form cannot be written with the parameters of its class: an atomic word, a fixed array, T | null, F<T>. Its type parameter stands after the policies under the name of the field. */
export class ExtraParameter implements ImplicitlyCopyable {
    readonly field: uint32;
    readonly name: string;
    readonly policy: string;

    constructor(field: uint32, name: string, policy: string) {
        design();
    }
}

/** [lld] The one native declaration of a generic class, record or union. */
export class GenericForm {
    readonly type: TypeId;
    /** [lld] The chosen name, unique in its namespace. */
    stem: string;
    /** [lld] The names of the source in the style of C#: K, V. Renamed only on a collision with an emitted value name. */
    readonly names: NativeParameter[];
    readonly extras: ExtraParameter[];
    readonly hook: string;
    called: boolean;

    constructor(type: TypeId, names: owned<NativeParameter[]>, extras: owned<ExtraParameter[]>, hook: string) {
        design();
    }

    definition(): string {
        design();
    }

    list(): string[] {
        design();
    }

    /** [lld] where KItems : struct, Items<K>, HashWork<K> */
    constraints(): string {
        design();
    }

    extra(field: uint32): ExtraParameter | null {
        design();
    }
}

export function constraints(names: NativeParameter[]): string {
    design();
}

/** [lld]
 * Every generic declaration of the program, selected before the closed layouts. Policies are a fixpoint:
 * a position has one if a field stores the value in a block, if a written body ends, copies or compares
 * it, or if it goes to a declaration with a policy at that position. Placement, loan cells, interior
 * words and storage names join over all applications of one declaration.
 */
export class Generics {
    readonly policies: Policies;

    constructor(program: Program, selected: Selection, definitions: Definitions, routines: Routines, style: boolean) {
        design();
    }

    member(member: uint32): string {
        design();
    }

    bounds(members: uint32[], name: string): string {
        design();
    }

    /** [lld] The form that a closed or open application uses. Null for a type without parameters. */
    form(type: TypeId): borrow<GenericForm | null, this> {
        design();
    }

    number(type: TypeId): uint32 | null {
        design();
    }

    product(program: Program, type: TypeId): uint32 {
        design();
    }

    count(): uint32 {
        design();
    }

    at(number: uint32): borrow<GenericForm, this> {
        design();
    }

    name(this: mut<Generics>, number: uint32, stem: string): void {
        design();
    }

    routine(
        program: Program,
        selected: Selection,
        definitions: Definitions,
        id: Id<InstanceKey>,
        taken: mut<Set<string>>,
    ): NativeParameter[] {
        design();
    }
}
