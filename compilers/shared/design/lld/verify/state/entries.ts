/** [lld]
 * Owns: One thing that a loan depends on: a region, the access and the way to it. The set of places reached by these
 *   ways and how to add a distinct end
 * Excludes: How they are stored
 */

import { design } from "../../design.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type SetId } from "../../base/identity/sets.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type List } from "../../platform/list.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

export class Crossing implements ImplicitlyCopyable {
    readonly cut: OperationId;
    readonly input: uint32;

    constructor(cut: OperationId, input: uint32) {
        design();
    }
}

export class Access implements ImplicitlyCopyable {
    readonly changes: boolean;
    readonly pins: boolean;
    readonly cleans: boolean;

    constructor(changes: boolean, pins: boolean, cleans: boolean) {
        design();
    }
}

export class Touch implements ImplicitlyCopyable {
    readonly changes: boolean;
    readonly whole: boolean;
    readonly shallow: boolean;

    constructor(changes: boolean, whole: boolean, shallow: boolean) {
        design();
    }
}

export class Way implements ImplicitlyCopyable {
    readonly through: SetId<Region>;
    readonly needs: SetId<Region>;
    readonly view: TypeId | null;

    /** [lld]
     * A shared loan from which the place was projected still prevents
     * changes throughout its original region. Null means that the reached
     * region alone suffices. This extent gives no access to another cell.
     */
    readonly extent: RegionId | null;

    /** [lld]
     * The path crossed a read loan to interior storage. The grant to
     * change the contents does not grant a write to this backing.
     */
    readonly readBacking: boolean;

    constructor(
        through: SetId<Region>,
        needs: SetId<Region>,
        view: TypeId | null,
        extent: RegionId | null,
        readBacking: boolean,
    ) {
        design();
    }

    seen(view: TypeId | null): Way {
        design();
    }

    same(other: Way): boolean {
        design();
    }
}

export function by(cells: SetId<Region>): Way {
    design();
}

export class Reached implements ImplicitlyCopyable {
    readonly region: RegionId;
    readonly way: Way;

    constructor(region: RegionId, way: Way) {
        design();
    }

    same(other: Reached): boolean {
        design();
    }
}

export class Reach {
    ends: List<Reached>;
    crossed: List<Reached>;
    type: TypeId;
    content: PassingMode;
    unchanged: boolean;

    constructor(start: RegionId, type: TypeId, content: PassingMode) {
        design();
    }

    direct(): boolean {
        design();
    }
}

export function addEnd(ends: mut<List<Reached>>, row: Reached): void {
    design();
}

export class Status implements ImplicitlyCopyable {
    readonly grant: OperationId | null;
    readonly cut: OperationId | null;
    readonly suspended: boolean;

    constructor(grant: OperationId | null, cut: OperationId | null, suspended: boolean) {
        design();
    }

    broken(by: OperationId): Status {
        design();
    }

    waiting(suspended: boolean): Status {
        design();
    }
}

export function supplied(): Status {
    design();
}
export function granted(by: OperationId): Status {
    design();
}

export class Entry implements ImplicitlyCopyable {
    readonly region: RegionId;
    readonly access: Access;
    readonly way: Way;
    readonly status: Status;

    constructor(region: RegionId, access: Access, way: Way, status: Status) {
        design();
    }

    changed(status: Status): Entry {
        design();
    }

    cleaning(): Entry {
        design();
    }
}
