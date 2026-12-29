/** [lld]
 * Owns: Placement and source permissions at a use for either read strategy
 * Excludes: deciding the native form
 */

import { design } from "../../design.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { StartChanges } from "../rows/outline.js";
import { type Verified } from "../../core/bodies/verified.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { type Original } from "./read-rule.js";

export { Original } from "./read-rule.js";
import type { Run, ReadPool } from "../../core/storage/run.js";

class Reads implements ImplicitlyCopyable {
    readonly delayed: boolean;
    constructor(delayed: boolean) {
        this.delayed = delayed;
    }
}
export type { Reads };
export const ordered = new Reads(false);
export const late = new Reads(true);

export class Site implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly order: uint32;
    constructor(operation: OperationId, order: uint32) {
        design();
    }
}

export class At implements ImplicitlyCopyable {
    readonly producer: OperationId;
    readonly here: boolean;
    readonly original: Original | null;
    constructor(producer: OperationId, here: boolean, original: Original | null) {
        design();
    }
}

export class Nesting {
    readonly changes: StartChanges;

    constructor(code: Verified, reads: Reads) {
        design();
    }

    at(site: Site): At | null {
        design();
    }
    via(run: Run<OperationRow, ReadPool>, index: uint32): OperationId {
        design();
    }
    spares(id: OperationId): boolean {
        design();
    }
}

export function nesting(code: Verified, reads: Reads): Nesting {
    design();
}
