import type { Id } from "../../base/identity/id.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { type owned, is, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { OpenNumber } from "../../types/builtins/open-numbers.js";
import type { Scalar } from "../../types/domains/value.js";
import type { ExternalId, InstanceId, InstanceKey } from "./key.js";
import type { Run, ProgramPool } from "./run.js";

// A symbolic scalar operand of a template. Only its domain is known until specialization.
// A type key is resolved before publishing or evaluating a closed body.
export class TypeKeyConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly subject: TypeId;

    constructor(type: TypeId, subject: TypeId) {
        this.type = type;
        this.subject = subject;
    }
}

export class StaticConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly term: TypeId;

    constructor(type: TypeId, term: TypeId) {
        this.type = type;
        this.term = term;
    }
}

// A number, a character or a truth value.
export class ScalarConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly value: Scalar;

    constructor(type: TypeId, value: Scalar) {
        this.type = type;
        this.value = value;
    }
}

export class TextConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly value: string;

    constructor(type: TypeId, value: owned<string>) {
        this.type = type;
        this.value = value;
    }
}

export class AbsentConstant implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        this.type = type;
    }
}

// An object by the positions of its fields, an array by its elements, or the payload of a union.
export class AggregateConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly components: Run<Constant, ProgramPool>;

    constructor(type: TypeId, components: Run<Constant, ProgramPool>) {
        this.type = type;
        this.components = components;
    }
}

export class ChangedElement implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly value: ConstantId;

    constructor(position: uint32, value: ConstantId) {
        this.position = position;
        this.value = value;
    }
}

// An array of zero values, except for these elements. Their positions rise.
export class FilledConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly changes: Run<ChangedElement, ProgramPool>;

    constructor(type: TypeId, changes: Run<ChangedElement, ProgramPool>) {
        this.type = type;
        this.changes = changes;
    }
}

// A function that is used as a value.
export class CallableConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly target: InstanceId | ExternalId;

    constructor(type: TypeId, target: InstanceId | ExternalId) {
        this.type = type;
        this.target = target;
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

export type SymbolicValue = OpenNumber | StaticConstant | TypeKeyConstant | InstanceKey;

// Identity belongs to the constant, including a checked string in a union.
export function storedType(row: Constant): TypeId {
    if (is<TextConstant>(row)) {
        return row.type;
    }
    if (is<TypeKeyConstant>(row)) {
        return row.type;
    }
    if (is<StaticConstant>(row)) {
        return row.type;
    }
    if (is<ScalarConstant>(row)) {
        return row.type;
    }
    if (is<AbsentConstant>(row)) {
        return row.type;
    }
    if (is<AggregateConstant>(row)) {
        return row.type;
    }
    if (is<FilledConstant>(row)) {
        return row.type;
    }
    if (is<CallableConstant>(row)) {
        return row.type;
    }
    return row.type;
}
