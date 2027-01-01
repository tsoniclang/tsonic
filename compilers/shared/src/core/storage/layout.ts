import {
    kindBlock,
    kindUnsafeCell,
    insideAt,
    type Kind,
    kindWord,
    kindCallable,
    kindInterface,
    kindNominal,
    kindRecord,
    kindUnion,
    produces,
} from "../../types/domains/domains.js";
import { type TypeId, type PassingMode } from "../../types/rows/type-rows.js";
import type { InstanceId } from "./key.js";
import type { DeviceClass } from "../../source/external.js";
import type { Category, RuntimeRole } from "../../source/facts.js";
import type { Origin } from "./origin.js";
import type { StepId } from "../../types/domains/steps.js";
import type { CallSignature } from "./signature.js";
import type { Run, ProgramPool } from "./run.js";
import { type owned, type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";

// Only a value of such a type knows what it contains.
export function hidden(kind: Kind): boolean {
    return kind.same(kindCallable) || kind.same(kindInterface);
}

// Its release does something, whatever it contains.
export function resource(kind: Kind): boolean {
    return kind.same(kindWord) || kind.same(kindBlock) || kind.same(kindUnsafeCell) || produces(kind);
}

// A closed type of another kind, such as a number or `Error`, is one value without parts and has no layout.
export function laidOut(kind: Kind): boolean {
    return (
        kind.same(kindNominal) ||
        kind.same(kindUnion) ||
        kind.same(kindRecord) ||
        insideAt(kind) !== null ||
        hidden(kind) ||
        resource(kind)
    );
}

// A record has no declaration. Its fields are public and writable.
export class FieldDeclaration implements ImplicitlyCopyable {
    readonly declared: TypeId;
    readonly origin: Origin;
    readonly frozen: boolean;
    readonly restricted: boolean;

    constructor(origin: Origin, declared: TypeId, frozen: boolean, restricted: boolean) {
        this.declared = declared;
        this.origin = origin;
        this.frozen = frozen;
        this.restricted = restricted;
    }
}

export class Field implements ImplicitlyCopyable {
    readonly declared: TypeId | null;
    // Null for a field of a record, which has no declaration.
    readonly origin: Origin | null;
    // As `ResultBinding.field` names it.
    readonly step: StepId;
    readonly name: string;
    readonly type: TypeId;
    readonly content: PassingMode;
    // It is declared `readonly`.
    readonly frozen: boolean;
    // It is declared `private`.
    readonly restricted: boolean;

    constructor(
        declaration: FieldDeclaration | null,
        step: StepId,
        name: owned<string>,
        type: TypeId,
        content: PassingMode,
    ) {
        this.declared = declaration === null ? null : declaration.declared;
        this.origin = declaration === null ? null : declaration.origin;
        this.step = step;
        this.name = name;
        this.type = type;
        this.content = content;
        this.frozen = declaration !== null && declaration.frozen;
        this.restricted = declaration !== null && declaration.restricted;
    }
}

export class PlatformClass implements ImplicitlyCopyable {
    readonly category: Category;
    readonly device: DeviceClass | null;
    readonly runtime: RuntimeRole | null;

    constructor(category: Category, device: DeviceClass | null, runtime: RuntimeRole | null) {
        this.category = category;
        this.device = device;
        this.runtime = runtime;
    }
}

export class ClassForm implements ImplicitlyCopyable {
    // It is one object with several names, and the program made it.
    readonly reference: boolean;
    // Null for a class of the program. Otherwise the platform decides what stands in a value of it.
    readonly category: Category | null;
    // Two values can be compared as objects.
    readonly compares: boolean;
    // The id that a target gave to the type of a library, or null.
    readonly external: string | null;

    readonly device: boolean;
    readonly encoded: boolean;
    readonly deviceFeature: string | null;
    readonly runtime: RuntimeRole | null;

    constructor(reference: boolean, platform: PlatformClass | null, compares: boolean, external: owned<string | null>) {
        const device = platform === null ? null : platform.device;
        this.runtime = platform === null ? null : platform.runtime;
        this.deviceFeature = device === null ? null : device.feature;
        this.device = device !== null;
        this.encoded = device !== null && device.encoded;
        this.reference = reference;
        this.category = platform === null ? null : platform.category;
        this.compares = compares;
        this.external = external;
    }
}

// A closed class. A `FieldStep` is a position in `fields`.
export class ClassLayout implements ImplicitlyCopyable {
    requiresFinish: boolean;
    readonly origin: Origin;
    readonly type: TypeId;
    readonly name: string;
    readonly form: ClassForm;
    readonly fields: Run<Field, ProgramPool>;

    constructor(origin: Origin, type: TypeId, name: owned<string>, form: ClassForm, fields: Run<Field, ProgramPool>) {
        this.requiresFinish = false;
        this.origin = origin;
        this.type = type;
        this.name = name;
        this.form = form;
        this.fields = fields;
    }
}

// A closed record type. The fields stand in the order of the type. All of them hold a value, and none is `readonly`.
export class RecordLayout implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly fields: Run<Field, ProgramPool>;

    constructor(type: TypeId, fields: Run<Field, ProgramPool>) {
        this.type = type;
        this.fields = fields;
    }
}

// A closed interface.
export class InterfaceLayout implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly type: TypeId;
    readonly name: string;
    readonly external: string | null;
    // One for each position of a `Delivery`.
    readonly requirements: Run<Requirement, ProgramPool>;

    constructor(
        origin: Origin,
        type: TypeId,
        name: owned<string>,
        external: owned<string | null>,
        requirements: Run<Requirement, ProgramPool>,
    ) {
        this.origin = origin;
        this.type = type;
        this.name = name;
        this.external = external;
        this.requirements = requirements;
    }
}

// A function that an interface asks for.
export class Requirement implements ImplicitlyCopyable {
    readonly name: string;
    // The id that a target gave to it, or null.
    readonly external: string | null;

    readonly signature: CallSignature;

    constructor(name: owned<string>, external: owned<string | null>, signature: CallSignature) {
        this.name = name;
        this.external = external;
        this.signature = signature;
    }
}

export class FieldPart implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly type: TypeId;

    constructor(position: uint32, type: TypeId) {
        this.position = position;
        this.type = type;
    }
}

// Only the active arm is released.
export class ArmPart implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        this.type = type;
    }
}

// All elements of an array, the last one first.
export class ElementsPart implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        this.type = type;
    }
}

// The payload of an `UnsafeCell` that needs cleanup.
export class PayloadPart implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        this.type = type;
    }
}

export type CleanupPart = FieldPart | ArmPart | ElementsPart | PayloadPart;

export function partType(part: CleanupPart): TypeId {
    if (is<FieldPart>(part)) {
        return part.type;
    }
    if (is<ArmPart>(part)) {
        return part.type;
    }
    return is<ElementsPart>(part) ? part.type : part.type;
}

// Only storage and language ends get a Release. An explicit copy can still need either.
export class NoEnd implements ImplicitlyCopyable {
    constructor() {}
}
export class Storage implements ImplicitlyCopyable {
    constructor() {}
}
export type EndKind = NoEnd | Storage | Cleanup;

// How a value of this type is released: first the hook on the whole value, then the parts in this order.
// A type whose release is plain has no row. A resource without parts still has one.
export class Cleanup implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly hook: InstanceId | null;
    readonly parts: Run<CleanupPart, ProgramPool>;

    constructor(type: TypeId, hook: InstanceId | null, parts: Run<CleanupPart, ProgramPool>) {
        this.type = type;
        this.hook = hook;
        this.parts = parts;
    }
}
