import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import type { InstanceKey, RequirementKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { type Subject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { type TypeId } from "@types/rows/type-rows";

/** [lld] What R extends Rule<K, V> gives for one parameter of Rule: a parameter in the scope of its declaration, or a closed type. */
export class BoundArgument implements ImplicitlyCopyable {
    readonly closed: TypeId | null;
    readonly declaration: uint32;
    readonly position: uint32;

    constructor(closed: TypeId | null, declaration: uint32, position: uint32) {
        design();
    }
}

/** [lld] The first call of a member whose interface has parameters. Its caller names them. */
export class OpenCall {
    readonly caller: Id<InstanceKey>;
    readonly owner: TypeId;
    readonly signature: TypeId;
    readonly variables: TypeId[];

    constructor(caller: Id<InstanceKey>, key: RequirementKey, variables: owned<TypeId[]>) {
        design();
    }
}

export function boundArgument(program: Program, subject: Subject | null, type: TypeId): BoundArgument | null {
    design();
}

export function openArguments(program: Program, key: RequirementKey): TypeId[] {
    design();
}

export function argumentOf(program: Program, key: InstanceKey, callee: uint32, row: BoundArgument): TypeId {
    design();
}

export function writable(program: Program, type: TypeId): boolean {
    design();
}

/** [lld] The parameters that get a composed type such as K[] from a caller. A bound that names one of them keeps closed bodies. */
export class Composed {
    constructor(program: Program, selected: Selection, source: Definitions) {
        design();
    }

    has(program: Program, subject: Subject, type: TypeId): boolean {
        design();
    }
}
