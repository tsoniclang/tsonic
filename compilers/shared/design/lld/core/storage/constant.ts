/** [lld]
 * Owns: Constant and component storage, including sparse changes and callable identities
 * Excludes: evaluating a constant
 */

import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { OpenNumber } from "../../types/builtins/open-numbers.js";
import type { Scalar } from "../../types/domains/value.js";
import type { ExternalId, InstanceId, InstanceKey } from "./key.js";
import type { Run, ProgramPool } from "./run.js";

export class TypeKeyConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly subject: TypeId;

    constructor(type: TypeId, subject: TypeId) {
        design();
    }
}

export class StaticConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly term: TypeId;

    constructor(type: TypeId, term: TypeId) {
        design();
    }
}

export class ScalarConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly value: Scalar;

    constructor(type: TypeId, value: Scalar) {
        design();
    }
}

export class TextConstant implements ImplicitlyCopyable {
    /** [lld] Exact semantic type of this text, including a checked named type. */
    readonly type: TypeId;
    readonly value: string;

    constructor(type: TypeId, value: owned<string>) {
        design();
    }
}

export class AbsentConstant implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

export class AggregateConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly components: Run<Constant, ProgramPool>;

    constructor(type: TypeId, components: Run<Constant, ProgramPool>) {
        design();
    }
}

export class ChangedElement implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly value: ConstantId;

    constructor(position: uint32, value: ConstantId) {
        design();
    }
}

export class FilledConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly changes: Run<ChangedElement, ProgramPool>;

    constructor(type: TypeId, changes: Run<ChangedElement, ProgramPool>) {
        design();
    }
}

export class CallableConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly target: InstanceId | ExternalId;

    constructor(type: TypeId, target: InstanceId | ExternalId) {
        design();
    }
}

export type Constant =
    | TypeKeyConstant
    | StaticConstant
    | OpenNumber
    | ScalarConstant
    | TextConstant
    | AbsentConstant
    | AggregateConstant
    | FilledConstant
    | CallableConstant;
export type ConstantId = Id<Constant>;

/** [lld] An open value has no executable id. A function value keeps the declaration
 * with its open arguments when no selected closed function supplies it. */
export type SymbolicValue = OpenNumber | StaticConstant | TypeKeyConstant | InstanceKey;

/** [lld] Every constant carries its type, even when two types have the same payload. */
export function storedType(row: Constant): TypeId {
    design();
}
