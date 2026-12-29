/** [lld]
 * Owns: The operations of a body that are left, and what each block then contains
 * Excludes: Deciding what is kept
 */

import { design } from "../design.js";
import { IdList } from "../base/identity/list.js";
import type { Ways } from "../core/bodies/ways.js";
import type { Body } from "../core/bodies/body.js";
import type { OperationId, OperationRow } from "../core/operations/operation.js";
import { type mut, type uint32 } from "../platform/core.js";
import { type List } from "../platform/list.js";

export class Kept {
    expanded: boolean;
    lists: List<IdList<OperationRow>>;
    count: uint32;

    constructor(operations: uint32) {
        design();
    }

    has(id: OperationId): boolean {
        design();
    }

    convert(this: mut<Kept>, id: OperationId): void {
        design();
    }

    width(id: OperationId): uint32 {
        design();
    }

    keep(this: mut<Kept>, id: OperationId, list: uint32): void {
        design();
    }

    drop(this: mut<Kept>, id: OperationId): void {
        design();
    }

    open(this: mut<Kept>, id: OperationId, blocks: uint32): uint32 {
        design();
    }

    rewind(this: mut<Kept>, first: uint32): void {
        design();
    }

    silence(this: mut<Kept>, id: OperationId): void {
        design();
    }
    handles(id: OperationId): boolean {
        design();
    }

    unwrap(this: mut<Kept>, id: OperationId, list: uint32): void {
        design();
    }

    project(ways: Ways, into: mut<Ways>): void {
        design();
    }

    list(id: OperationId, part: uint32): uint32 {
        design();
    }
}

export function allOf(body: Body): Kept {
    design();
}
