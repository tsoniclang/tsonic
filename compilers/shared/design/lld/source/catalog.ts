/** [lld]
 * Data and work: Modules in the order in which they came, found by their key; transferable units; the text of each
 *   module, also after its unit was taken, the targets required by each file. `Extents`: the places of a pass as
 *   the caller sees them
 * Excludes: parsing unreachable files
 */

import { design } from "../design.js";
import { Extent, Units } from "../base/text/units.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import type { SourceText } from "../platform/text.js";
import {
    type DescribedUnit,
    FormUnit,
    UnitSource,
    type ModuleId,
    type ModuleKey,
    type SourcePaths,
} from "./project.js";
import type { Span } from "./span.js";

export class TargetSet {
    constructor() {
        design();
    }
    add(this: mut<TargetSet>, name: string): boolean {
        design();
    }
    covers(required: TargetSet): boolean {
        design();
    }
    listed(): string {
        design();
    }
    copied(): TargetSet {
        design();
    }
}

export class Catalog {
    constructor() {
        design();
    }

    add(
        this: mut<Catalog>,
        key: ModuleKey,
        paths: SourcePaths,
        text: SourceText,
        role: owned<DescribedUnit | FormUnit | null>,
        shared: boolean,
    ): ModuleId {
        design();
    }

    find(key: ModuleKey): ModuleId | null {
        design();
    }

    offsets(id: ModuleId): Units {
        design();
    }

    module(key: ModuleKey): ModuleId | null {
        design();
    }

    form(id: ModuleId): ModuleId | null {
        design();
    }

    formCount(): uint32 {
        design();
    }
    formAt(position: uint32): ModuleId {
        design();
    }
    inForce(form: ModuleId): ModuleId | null {
        design();
    }

    hasPackage(instance: string): boolean {
        design();
    }
    count(): uint32 {
        design();
    }
    key(id: ModuleId): borrow<ModuleKey, this> {
        design();
    }

    use(this: mut<Catalog>, id: ModuleId, name: string): boolean {
        design();
    }
    targets(id: ModuleId): borrow<TargetSet, this> {
        design();
    }

    unit(id: owned<ModuleId>): borrow<UnitSource, this> {
        design();
    }

    take(this: mut<Catalog>, id: ModuleId): UnitSource {
        design();
    }
}

export class Extents {
    constructor(catalog: Catalog) {
        design();
    }

    at(span: Span): Extent {
        design();
    }
}

export class Route implements ImplicitlyCopyable {
    readonly owner: string;
    readonly specifier: string;
    readonly destination: ModuleKey;

    constructor(owner: owned<string>, specifier: owned<string>, destination: ModuleKey) {
        design();
    }
}
