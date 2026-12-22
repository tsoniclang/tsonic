import type { TypeId } from "../types/type-rows.js";
import type { ConstantId } from "../core/constant.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import type { Origin } from "../core/origin.js";
import type { Run } from "../core/run.js";
import { move, type ImplicitlyCopyable, type owned, type uint32 } from "../platform/core.js";
import type { ExternalRules } from "../source/external.js";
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

export class External {
    readonly origin: Origin;
    readonly module: ModuleId;
    readonly name: string;
    readonly signature: CallSignature;
    readonly rules: ExternalRules;

    constructor(definition: Definition, signature: CallSignature, rules: owned<ExternalRules>) {
        this.origin = definition.origin;
        this.module = definition.module;
        this.name = definition.name;
        this.signature = signature;
        this.rules = move(rules);
    }
}

export class ModuleConstant implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly module: ModuleId;
    readonly name: string;
    readonly type: TypeId;
    readonly value: ConstantId;

    constructor(definition: Definition, type: TypeId, value: ConstantId) {
        this.origin = definition.origin;
        this.module = definition.module;
        this.name = definition.name;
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
