import type { Id } from "@base/identity/id";
import type { Type } from "./type.js";
/** [lld] A type parameter has a native constraint type. Keep its imported traits as bindings and its conjunction as a type expression. */
/** [lld] The constraint of a type variable describes the operations the emitted body needs. Value bindings have no constraint. */
import { Run } from "./run.js";
/** [lld] Keep the requested declaration name separate from a generated suggestion and the first suffix. A run into the module name list holds any further candidates. A null wanted name remains an unnamed temporary for ownership. The stem changes neither reference identity nor transfer. */
import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";

export class Binding implements ImplicitlyCopyable {
    readonly wanted: string | null;
    /** [lld] A declaration fixed by selection or an authored local name of an import, ahead of generated bindings in this scope. */
    constraint: Id<Type> | null;
    fixed: boolean;
    suggestion: string;
    firstSuffix: uint32;
    alternatives: Run<string>;

    capture: boolean;

    constructor(wanted: string | null) {
        design();
    }
}

export function definition(name: string): Binding {
    design();
}

export function temporary(suggestion: string, firstSuffix: uint32): Binding {
    design();
}
