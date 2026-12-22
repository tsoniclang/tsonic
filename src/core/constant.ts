import type { Id } from "../base/id.js";
import type { TypeId } from "../types/type-rows.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";
import type { Scalar } from "../types/value.js";
import type { ExternalId, InstanceId } from "./key.js";
import type { Run } from "./run.js";

// A number, a truth value or an index.
export class ScalarConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly value: Scalar;

    constructor(type: TypeId, value: Scalar) {
        this.type = type;
        this.value = value;
    }
}

export class TextConstant implements ImplicitlyCopyable {
    readonly value: string;

    constructor(value: string) { this.value = value; }
}

export class AbsentConstant implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) { this.type = type; }
}

// An object by the positions of its fields, an array by its elements, or the payload of a union.
export class AggregateConstant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly components: Run<Constant>;

    constructor(type: TypeId, components: Run<Constant>) {
        this.type = type;
        this.components = components;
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

export type Constant = ScalarConstant | TextConstant | AbsentConstant | AggregateConstant | CallableConstant;
export type ConstantId = Id<Constant>;
