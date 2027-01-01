/** [lld]
 * For each declared field retain its unsubstituted type. A structural record has no enclosing generic declaration. Its field has no such origin.
 * Owns: `ClassLayout`, `ClassForm`, `RecordLayout`, `InterfaceLayout`, `Requirement`, `Field`, `Cleanup` and its parts
 * Excludes: sizes and representation
 */

import { design } from "../../design.js";
import { type Kind } from "../../types/domains/domains.js";
import { type TypeId, type PassingMode } from "../../types/rows/type-rows.js";
import type { InstanceId } from "./key.js";
import type { DeviceClass } from "../../source/external.js";
import type { Category, RuntimeRole } from "../../source/facts.js";
import type { Origin } from "./origin.js";
import type { StepId } from "../../types/domains/steps.js";
import type { CallSignature } from "./signature.js";
import type { Run, ProgramPool } from "./run.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";

export function hidden(kind: Kind): boolean {
    design();
}

export function resource(kind: Kind): boolean {
    design();
}

export function laidOut(kind: Kind): boolean {
    design();
}

export class FieldDeclaration implements ImplicitlyCopyable {
    readonly declared: TypeId;
    readonly origin: Origin;
    readonly frozen: boolean;
    readonly restricted: boolean;

    constructor(origin: Origin, declared: TypeId, frozen: boolean, restricted: boolean) {
        design();
    }
}

export class Field implements ImplicitlyCopyable {
    readonly declared: TypeId | null;
    readonly origin: Origin | null;
    /** [lld] The step of this field on the way to a loan, as `ResultBinding.field` gives it. A target finds with it which field of a
     * closed type an input lends to. */
    readonly step: StepId;
    readonly name: string;
    readonly type: TypeId;
    readonly content: PassingMode;
    readonly frozen: boolean;
    readonly restricted: boolean;

    constructor(
        declaration: FieldDeclaration | null,
        step: StepId,
        name: owned<string>,
        type: TypeId,
        content: PassingMode,
    ) {
        design();
    }
}

export class PlatformClass implements ImplicitlyCopyable {
    readonly category: Category;
    readonly device: DeviceClass | null;
    readonly runtime: RuntimeRole | null;

    constructor(category: Category, device: DeviceClass | null, runtime: RuntimeRole | null) {
        design();
    }
}

export class ClassForm implements ImplicitlyCopyable {
    readonly reference: boolean;
    readonly category: Category | null;
    readonly compares: boolean;
    readonly external: string | null;

    readonly device: boolean;
    readonly encoded: boolean;
    readonly deviceFeature: string | null;
    readonly runtime: RuntimeRole | null;

    constructor(reference: boolean, platform: PlatformClass | null, compares: boolean, external: owned<string | null>) {
        design();
    }
}

export class ClassLayout implements ImplicitlyCopyable {
    requiresFinish: boolean;
    readonly origin: Origin;
    readonly type: TypeId;
    readonly name: string;
    readonly form: ClassForm;
    readonly fields: Run<Field, ProgramPool>;

    constructor(origin: Origin, type: TypeId, name: owned<string>, form: ClassForm, fields: Run<Field, ProgramPool>) {
        design();
    }
}

export class RecordLayout implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly fields: Run<Field, ProgramPool>;

    constructor(type: TypeId, fields: Run<Field, ProgramPool>) {
        design();
    }
}

export class InterfaceLayout implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly type: TypeId;
    readonly name: string;
    readonly external: string | null;
    readonly requirements: Run<Requirement, ProgramPool>;

    constructor(
        origin: Origin,
        type: TypeId,
        name: owned<string>,
        external: owned<string | null>,
        requirements: Run<Requirement, ProgramPool>,
    ) {
        design();
    }
}

export class Requirement implements ImplicitlyCopyable {
    /** [lld] Authored member name for a call through this interface slot. */
    readonly name: string;
    readonly external: string | null;

    readonly signature: CallSignature;

    constructor(name: owned<string>, external: owned<string | null>, signature: CallSignature) {
        design();
    }
}

export class FieldPart implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly type: TypeId;

    constructor(position: uint32, type: TypeId) {
        design();
    }
}

export class ArmPart implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

export class ElementsPart implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

export class PayloadPart implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

export type CleanupPart = FieldPart | ArmPart | ElementsPart | PayloadPart;

export function partType(part: CleanupPart): TypeId {
    design();
}

export class NoEnd implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}
export class Storage implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}
export type EndKind = NoEnd | Storage | Cleanup;

export class Cleanup implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly hook: InstanceId | null;
    readonly parts: Run<CleanupPart, ProgramPool>;

    constructor(type: TypeId, hook: InstanceId | null, parts: Run<CleanupPart, ProgramPool>) {
        design();
    }
}
