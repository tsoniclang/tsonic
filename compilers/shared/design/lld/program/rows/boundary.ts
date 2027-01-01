/** [lld]
 * Owns: `External`, `ModuleConstant`, `Entry`, `ExportedAlias`, `Module`, `Site`
 * Carry the uninstantiated callable signature alongside its selected contract. The receiver, or the result for a constructor, comes from the declaring class.
 * Excludes: loading an implementation
 */

import { design } from "../../design.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { Application } from "../../core/bodies/function.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type ImplicitlyCopyable, type owned, type uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { ExternalRules } from "../../source/external.js";
import type { ModuleId } from "../../source/project.js";
import type { CallSignature, Definition } from "../../core/storage/signature.js";

export class Overload {
    pattern: TypeId | null;
    readonly declaringClass: DeclarationId | null;
    readonly position: uint32;

    readonly deviceBody: InstanceId | null;
    /** [lld] One for opaque transport at each signature input including the receiver, then the result. */
    opaque: Uint32Vector;
    /** [lld] Declared parameters only, excluding the receiver. A pattern has no single name. */
    names: List<string | null>;

    constructor(
        declaringClass: DeclarationId | null,
        position: uint32,
        deviceBody: InstanceId | null,
        opaque: owned<Uint32Vector>,
    ) {
        design();
    }
}

export class External {
    readonly pattern: TypeId | null;
    readonly origin: Origin;
    readonly module: ModuleId;
    readonly name: string;
    readonly declaringClass: DeclarationId | null;
    readonly overload: uint32;
    readonly application: Application;
    readonly signature: CallSignature;
    readonly deviceBody: InstanceId | null;
    /** [lld] One for opaque transport at each signature input including the receiver, then the result. */
    readonly opaque: Uint32Vector;
    readonly rules: ExternalRules;

    constructor(
        definition: Definition,
        overload: owned<Overload>,
        application: Application,
        signature: CallSignature,
        rules: owned<ExternalRules>,
    ) {
        design();
    }

    /** [lld] Position in signature.inputs. Return null for the receiver or an unnamed input. A constructor has no receiver position. */
    parameterName(position: uint32): string | null {
        design();
    }

    constructs(): boolean {
        design();
    }
}

export class ModuleConstant implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly module: ModuleId;
    readonly owner: DeclarationId | null;
    readonly name: string;
    readonly type: TypeId;
    readonly value: ConstantId;

    constructor(definition: Definition, owner: DeclarationId | null, type: TypeId, value: ConstantId) {
        design();
    }
}

export class ExportedAlias implements ImplicitlyCopyable {
    readonly root: ModuleId;
    readonly name: string;
    readonly type: TypeId;
    readonly origin: Origin;

    constructor(root: ModuleId, name: owned<string>, type: TypeId, origin: Origin) {
        design();
    }
}

export class Entry implements ImplicitlyCopyable {
    readonly root: ModuleId;
    readonly name: string;
    readonly instance: InstanceId;
    readonly origin: Origin;

    constructor(root: ModuleId, name: owned<string>, instance: InstanceId, origin: Origin) {
        design();
    }
}

export class Module implements ImplicitlyCopyable {
    readonly packageInstance: string;
    readonly name: string;
    readonly path: string;

    constructor(packageInstance: owned<string>, name: owned<string>, path: owned<string>) {
        design();
    }

    language(): boolean {
        design();
    }
}

export class Site implements ImplicitlyCopyable {
    readonly module: ModuleId;
    readonly start: uint32;
    readonly end: uint32;

    constructor(module: ModuleId, start: uint32, end: uint32) {
        design();
    }
}
