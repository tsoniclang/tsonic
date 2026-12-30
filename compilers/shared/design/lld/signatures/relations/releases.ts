/** [lld]
 * Owns: Whether the release of a value of a type can fail
 * Excludes: Which values are released
 * Use scoped structural copy and thread projections when checking release obligations. No rights
 * follow from the spelling of a bound.
 */

import { design } from "../../design.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";

class Release implements ImplicitlyCopyable {
    readonly rank: uint32;

    constructor(rank: uint32) {
        this.rank = rank;
    }
    same(other: Release): boolean {
        design();
    }
}

export type { Release };

export const releaseQuiet = new Release(0);
export const releaseOpen = new Release(2);
export const releaseFails = new Release(3);

export class Releases {
    work: uint32;

    constructor() {
        design();
    }

    of(this: mut<Releases>, headers: Headers, bindings: Bindings, type: TypeId): Release {
        design();
    }
}
