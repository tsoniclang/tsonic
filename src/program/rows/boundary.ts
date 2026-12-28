import { type TypeId, Variable } from "../../types/rows/type-rows.js";
import type { NumericDomain } from "../../names/declarations/standard.js";
import type { Types } from "../../types/formation/formation.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { Application } from "../../core/bodies/function.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { is, move, type ImplicitlyCopyable, type owned, type uint32 } from "../../platform/core.js";
import type { ExternalRules } from "../../source/external.js";
import type { ModuleId } from "../../source/project.js";
import type { CallSignature, Definition } from "../../core/storage/signature.js";

// Position of the operation in its declaring module or class.
export class Overload implements ImplicitlyCopyable {
    readonly declaringClass: DeclarationId | null;
    readonly position: uint32;

    constructor(declaringClass: DeclarationId | null, position: uint32) {
        this.declaringClass = declaringClass;
        this.position = position;
    }
}

// A reader must check the original request, even when no application is used.
export class ModuleRequest {
    readonly origin: Origin;
    readonly module: ModuleId;
    readonly name: string;
    private readonly declaration: DeclarationId;
    readonly arity: uint32;
    readonly signature: TypeId;
    readonly rules: ExternalRules;

    constructor(definition: Definition, declaration: DeclarationId, arity: uint32, signature: TypeId, rules: owned<ExternalRules>) {
        this.origin = definition.origin;
        this.module = definition.module;
        this.name = definition.name;
        this.declaration = declaration;
        this.arity = arity;
        this.signature = signature;
        this.rules = move(rules);
    }

    parameter(types: Types, type: TypeId): uint32 | null {
        const shape = types.at(type).shape;
        if (!is<Variable>(shape) || shape.asked || !shape.declaration.same(this.declaration)) return null;
        return shape.position;
    }

    plain(types: Types, slot: uint32): boolean { return types.bounds.plainBound(this.declaration, slot); }

    // Null means that there is no numeric restriction.
    number(types: Types, slot: uint32, domain: NumericDomain): boolean | null {
        const bound = types.bounds.numbers(this.declaration, slot);
        return bound === null ? null : bound.has(domain);
    }
}

export class External {
    readonly origin: Origin;
    readonly module: ModuleId;
    readonly name: string;
    // A static member belongs to a class even when no value has its type.
    readonly declaringClass: DeclarationId | null;
    readonly overload: uint32;
    readonly application: Application;
    readonly signature: CallSignature;
    readonly rules: ExternalRules;

    constructor(definition: Definition, overload: Overload, application: Application,
        signature: CallSignature, rules: owned<ExternalRules>) {
        this.origin = definition.origin;
        this.module = definition.module;
        this.name = definition.name;
        this.declaringClass = overload.declaringClass;
        this.overload = overload.position;
        this.application = application;
        this.signature = signature;
        this.rules = move(rules);
    }

    constructs(): boolean { return this.application.owner !== null && !this.signature.receiver; }
}

export class ModuleConstant implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly module: ModuleId;
    // The class in which it stands. Null for one that stands in the module itself.
    readonly owner: DeclarationId | null;
    readonly name: string;
    readonly type: TypeId;
    readonly value: ConstantId;

    constructor(definition: Definition, owner: DeclarationId | null, type: TypeId, value: ConstantId) {
        this.origin = definition.origin;
        this.module = definition.module;
        this.owner = owner;
        this.name = definition.name;
        this.type = type;
        this.value = value;
    }
}

// A public type spelling belongs to a root. The origin is the written alias declaration.
export class ExportedAlias implements ImplicitlyCopyable {
    readonly root: ModuleId;
    readonly name: string;
    readonly type: TypeId;
    readonly origin: Origin;

    constructor(root: ModuleId, name: string, type: TypeId, origin: Origin) {
        this.root = root;
        this.name = name;
        this.type = type;
        this.origin = origin;
    }
}

// A function that a root module exports.
export class Entry implements ImplicitlyCopyable {
    readonly root: ModuleId;
    readonly name: string;
    readonly instance: InstanceId;
    readonly origin: Origin;

    constructor(root: ModuleId, name: string, instance: InstanceId, origin: Origin) {
        this.root = root;
        this.name = name;
        this.instance = instance;
        this.origin = origin;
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

    // The source of the language, such as `Indexed` and `FunctionAst`. It is the last one and has no name for people.
    language(): boolean { return this.packageInstance === "" && this.name === "" && this.path === ""; }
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
