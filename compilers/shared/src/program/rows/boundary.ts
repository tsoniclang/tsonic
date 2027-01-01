import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { Application } from "../../core/bodies/function.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { move, type ImplicitlyCopyable, type owned, type uint32 } from "../../platform/core.js";
import { createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { ExternalRules } from "../../source/external.js";
import type { ModuleId } from "../../source/project.js";
import type { CallSignature, Definition } from "../../core/storage/signature.js";

// The selected operation and its optional implementation on the device.
export class Overload {
    pattern: TypeId | null;
    readonly declaringClass: DeclarationId | null;
    readonly position: uint32;

    readonly deviceBody: InstanceId | null;
    opaque: Uint32Vector;
    names: List<string | null>;

    constructor(
        declaringClass: DeclarationId | null,
        position: uint32,
        deviceBody: InstanceId | null,
        opaque: owned<Uint32Vector>,
    ) {
        this.deviceBody = deviceBody;
        this.opaque = move(opaque);
        this.names = createList<string | null>();
        this.declaringClass = declaringClass;
        this.pattern = null;
        this.position = position;
    }
}

export class External {
    readonly pattern: TypeId | null;
    readonly origin: Origin;
    readonly module: ModuleId;
    readonly name: string;
    // A static member belongs to a class even when no value has its type.
    readonly declaringClass: DeclarationId | null;
    readonly overload: uint32;
    readonly application: Application;
    readonly signature: CallSignature;
    readonly deviceBody: InstanceId | null;
    readonly opaque: Uint32Vector;
    readonly rules: ExternalRules;
    private readonly names: List<string | null>;

    constructor(
        definition: Definition,
        overload: owned<Overload>,
        application: Application,
        signature: CallSignature,
        rules: owned<ExternalRules>,
    ) {
        this.pattern = overload.pattern;
        this.origin = definition.origin;
        this.module = definition.module;
        this.name = definition.name;
        this.declaringClass = overload.declaringClass;
        this.overload = overload.position;
        this.application = application;
        this.signature = signature;
        this.deviceBody = overload.deviceBody;
        const empty = zeros(0);
        this.opaque = move(overload.opaque);
        overload.opaque = move(empty);
        const emptyNames = createList<string | null>();
        this.names = move(overload.names);
        overload.names = move(emptyNames);
        this.rules = move(rules);
    }

    parameterName(position: uint32): string | null {
        if (this.signature.receiver && position === 0) {
            return null;
        }
        const slot = this.signature.receiver ? position - 1 : position;
        return slot < rowCount(this.names) ? rowAt(this.names, slot) : null;
    }

    constructs(): boolean {
        return this.application.owner !== null && !this.signature.receiver;
    }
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

    constructor(root: ModuleId, name: owned<string>, type: TypeId, origin: Origin) {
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

    constructor(root: ModuleId, name: owned<string>, instance: InstanceId, origin: Origin) {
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

    constructor(packageInstance: owned<string>, name: owned<string>, path: owned<string>) {
        this.packageInstance = packageInstance;
        this.name = name;
        this.path = path;
    }

    // The source of the language, such as `FunctionAst`. It is the last one and has no name for people.
    language(): boolean {
        return this.packageInstance === "" && this.name === "" && this.path === "";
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
