/** [lld] The parameters of a body: those of its class, then its own. An own parameter of a method can stand for one of the class. */
import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import { type ImplicitlyCopyable, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { type TypeId } from "@types/rows/type-rows";
import { type Generics } from "./generic.js";
import type { Layout } from "./layout.js";

/** [lld] The parameters of a body, or of the fields of a class: those of the class, then the own ones of the routine. */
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

    actual(program: Program, position: uint32): TypeId {
        design();
    }

    /** [lld] The place of a parameter of the declaration. Null for any other type. */
    position(program: Program, type: TypeId): uint32 | null {
        design();
    }

    /** [lld] The parameter of the class that this own parameter of the method stands for. */
    alias(program: Program, position: uint32): uint32 | null {
        design();
    }

    /** [lld] Whether every own parameter stands for one of the class, so that the body has those of the class alone. */
    plain(program: Program): boolean {
        design();
    }

    /** [lld] Whether a value of the type owns a value of this one parameter. */
    owns(program: Program, generics: Generics, type: TypeId, position: uint32): boolean {
        design();
    }
}

export function routineSubject(program: Program, layout: Layout, id: InstanceId): Subject {
    design();
}

export function classSubject(program: Program, type: TypeId): Subject {
    design();
}
