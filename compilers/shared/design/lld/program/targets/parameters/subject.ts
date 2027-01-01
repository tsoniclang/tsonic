/** [lld]
 * The parameters that one body, or the fields of one class, can name: those of the class first, then
 * the own ones of the routine. A parameter is known by its declaration. An own parameter of a method
 * that stands for one of the class is that parameter: get<U>(this: Map<K, U>) names V as U.
 */
import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { InstanceId } from "../../../core/storage/key.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { Selection } from "../publication/select.js";

export class Subject implements ImplicitlyCopyable {
    readonly routine: InstanceId | null;
    readonly owner: TypeId | null;
    readonly offset: uint32;
    readonly count: uint32;
    constructor(
        routine: InstanceId | null,
        owner: TypeId | null,
        offset: uint32,
        count: uint32,
        receiver: TypeId | null,
    ) {
        design();
    }
    /** [lld] The closed argument at a position. */
    actual(program: Program, position: uint32): TypeId {
        design();
    }
    /** [lld] The position that a variable stands for. Null for every other type and for a foreign variable. */
    position(program: Program, type: TypeId): uint32 | null {
        design();
    }
    /** [lld] The class parameter that an own parameter of the method stands for. */
    alias(program: Program, position: uint32): uint32 | null {
        design();
    }
    /** [lld] Whether every own parameter stands for one of the class. */
    plain(program: Program): boolean {
        design();
    }
    /** [lld] Whether the type is written with this parameter, at any depth. */
    names(program: Program, type: TypeId, position: uint32): boolean {
        design();
    }
    /** [lld] Mark every parameter that the type is written with. */
    mark(program: Program, type: TypeId, marks: mut<Uint32Vector>): void {
        design();
    }
}

export function routineSubject(program: Program, selected: Selection, id: InstanceId): Subject {
    design();
}

export function classSubject(program: Program, type: TypeId): Subject {
    design();
}
