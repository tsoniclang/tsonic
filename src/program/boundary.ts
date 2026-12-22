import type { TypeId } from "../base/ids.js";
import type { ConstantId } from "../core/constant.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import type { Origin } from "../core/origin.js";
import type { Run } from "../core/run.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";
import type { ParameterRule } from "../source/parameter.js";
import type { OperationEffects } from "../source/provider-effects.js";
import type { ModuleId } from "../source/project.js";
import type { CallSignature, Definition } from "./signature.js";

// A class that is seen through an interface: one function for each position of the interface.
export class Delivery implements ImplicitlyCopyable {
    readonly concrete: TypeId;
    readonly seen: TypeId;
    readonly functions: Run<InstanceKey>;

    constructor(concrete: TypeId, seen: TypeId, functions: Run<InstanceKey>) {
        this.concrete = concrete;
        this.seen = seen;
        this.functions = functions;
    }
}

export class ProviderEffects implements ImplicitlyCopyable {
    readonly operation: OperationEffects;
    readonly parameters: Run<ParameterRule>;

    constructor(operation: OperationEffects, parameters: Run<ParameterRule>) {
        this.operation = operation;
        this.parameters = parameters;
    }
}

export class External implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly module: ModuleId;
    readonly name: string;
    readonly revision: string;
    // Position of the declaration in the contract text.
    readonly start: uint32;
    readonly signature: CallSignature;
    readonly effects: ProviderEffects;

    constructor(definition: Definition, revision: string, start: uint32, signature: CallSignature,
        effects: ProviderEffects) {
        this.effects = effects;
        this.origin = definition.origin;
        this.module = definition.module;
        this.name = definition.name;
        this.revision = revision;
        this.start = start;
        this.signature = signature;
    }
}

export class ModuleConstant implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly module: ModuleId;
    readonly name: string;
    readonly type: TypeId;
    readonly value: ConstantId;

    constructor(origin: Origin, module: ModuleId, name: string, type: TypeId, value: ConstantId) {
        this.origin = origin;
        this.module = module;
        this.name = name;
        this.type = type;
        this.value = value;
    }
}

// A function that a root module exports.
export class Entry implements ImplicitlyCopyable {
    readonly root: ModuleId;
    readonly name: string;
    readonly instance: InstanceId;

    constructor(root: ModuleId, name: string, instance: InstanceId) {
        this.root = root;
        this.name = name;
        this.instance = instance;
    }
}

export class Module implements ImplicitlyCopyable {
    readonly packageInstance: string;
    readonly name: string;
    // The path that is shown to the user.
    readonly path: string;

    constructor(packageInstance: string, name: string, path: string) {
        this.packageInstance = packageInstance;
        this.name = name;
        this.path = path;
    }
}

export class Site implements ImplicitlyCopyable {
    readonly module: ModuleId;
    readonly start: uint32;
    readonly end: uint32;

    constructor(module: ModuleId, start: uint32, end: uint32) {
        this.module = module;
        this.start = start;
        this.end = end;
    }
}
