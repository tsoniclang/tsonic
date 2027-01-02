/** [lld] Name a substitution by the declaration and position of each binder.
 * Read a parameter once, at its first occurrence in the open type. Supply parts
 * refer to arguments in declaration order. For an optional only the non-null
 * arm is an argument. A computed number has its free parameters as arguments.
 * Applying the empty substitution is identity. Never intern types here. */
import { design } from "../../../design.js";
import type { IdList } from "../../../base/identity/list.js";
import type { mut, uint32 } from "../../../platform/core.js";
import type { TypeId, TypeRange, TypeRow } from "../../../types/rows/type-rows.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { Program } from "../../rows/program.js";
import type { Subject } from "./need.js";

export function sameSubject(left: Subject, right: Subject): boolean {
    design();
}

export function variables(program: Program, term: TypeId): IdList<TypeRow> {
    design();
}

export function argument(program: Program, term: TypeId, at: uint32): TypeId {
    design();
}

export function owner(program: Program, type: TypeId): DeclarationId | null {
    design();
}

export class Arguments {
    constructor() {
        design();
    }
    bind(this: mut<Arguments>, formal: TypeId, actual: Subject): void {
        design();
    }
    apply(this: mut<Arguments>, program: Program, declaration: DeclarationId, actuals: TypeRange): void {
        design();
    }
    at(formal: TypeId): Subject {
        design();
    }
}
