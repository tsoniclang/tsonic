/** [lld]
 * Data and work: `ModuleKey(instance, module, number)`, with zero for the original module and positive numbers for its
 *   generated texts. `UnitSource(id, key, paths, text, role)` uses a described module with references, a common form
 *   pointing to its target module or null for an ordinary unit. Also owns the names reserved by the language
 * Excludes: module lookup
 */

import { design } from "../design.js";
import { type borrow, type ImplicitlyCopyable, type int32, type owned, type uint32 } from "../platform/core.js";
import type { List } from "../platform/list.js";
import type { SourceText } from "../platform/text.js";
import type { Id } from "../base/identity/id.js";
import type { IdList } from "../base/identity/list.js";

export type ModuleId = Id<ModuleKey>;

export function validFlag(value: boolean): boolean {
    design();
}

export function languagePath(text: string): boolean {
    design();
}

export function libraryReservation(name: string): string | null {
    design();
}

export class PackageNames {
    /** [lld] Group modules in canonical module order by full instance. Reserve the bare package names, including scope, before numbering collisions. Never include a version or an installation path in the emitted name. */
    constructor(instances: List<string>) {
        design();
    }
    /** [lld] Package part of the logical path for the module at position. */
    at(position: uint32): borrow<string, this> {
        design();
    }
}

export class ModuleKey implements ImplicitlyCopyable {
    readonly instance: string;
    readonly module: string;

    constructor(instance: owned<string>, module: owned<string>, number: uint32) {
        design();
    }

    numbered(number: uint32): ModuleKey {
        design();
    }

    text(): uint32 | null {
        design();
    }

    valid(): boolean {
        design();
    }

    language(): boolean {
        design();
    }

    compare(other: ModuleKey): int32 {
        design();
    }
}

export class DriverInput implements ImplicitlyCopyable {
    readonly slot: string;
    readonly key: ModuleKey;
    readonly exported: string;

    constructor(slot: owned<string>, key: ModuleKey, exported: owned<string>) {
        design();
    }
}

export class DriverSource implements ImplicitlyCopyable {
    readonly key: ModuleKey;
    readonly registration: ModuleKey;
    readonly launch: string;
    readonly worker: string | null;
    readonly start: boolean;

    constructor(
        key: ModuleKey,
        registration: ModuleKey,
        launch: owned<string>,
        worker: owned<string | null>,
        application: boolean,
    ) {
        design();
    }
}

export class SourcePaths implements ImplicitlyCopyable {
    readonly logical: string;
    readonly physical: string;
    readonly diagnostic: string;

    constructor(logical: owned<string>, physical: owned<string>, diagnostic: owned<string>) {
        design();
    }
}

export class DescribedUnit {
    readonly references: IdList<ModuleKey>;
    constructor(references: owned<IdList<ModuleKey>>) {
        design();
    }
}

export class FormUnit implements ImplicitlyCopyable {
    readonly module: ModuleId;
    constructor(module: ModuleId) {
        design();
    }
}

export class UnitSource {
    shared: boolean;

    constructor(
        id: ModuleId,
        key: ModuleKey,
        paths: SourcePaths,
        text: SourceText,
        role: owned<DescribedUnit | FormUnit | null>,
    ) {
        design();
    }

    computed(id: ModuleId, number: uint32, text: SourceText): UnitSource {
        design();
    }

    id(): ModuleId {
        design();
    }

    key(): ModuleKey {
        design();
    }

    logicalPath(): borrow<string, this> {
        design();
    }

    physicalPath(): borrow<string, this> {
        design();
    }

    diagnosticPath(): borrow<string, this> {
        design();
    }

    form(): boolean {
        design();
    }

    inForce(): ModuleId | null {
        design();
    }

    described(): boolean {
        design();
    }

    reference(slot: uint32): ModuleId | null {
        design();
    }

    text(): SourceText {
        design();
    }
}
