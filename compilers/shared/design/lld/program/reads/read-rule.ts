/** [lld]
 * Owns: Read timing parameter for the placement view
 * Excludes: a second permission
 */

import { design } from "../../design.js";
import { type Use, type Verified } from "../../core/bodies/verified.js";
import { type PlaceId } from "../../core/storage/place.js";
import { Pool } from "../../core/storage/pool.js";
import type { Run, ReadPool } from "../../core/storage/run.js";
import { type SlotAccess } from "./slot-access.js";
import type { BodyRows } from "../../core/bodies/body.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Operation, OperationRow, OperationId } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type mut, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";

export class Moment {
    readonly operation: Operation;
    readonly time: uint32;
    readonly releases: boolean;

    constructor(operation: Operation, time: uint32, releases: boolean) {
        design();
    }
}

export interface ReadRule {
    settled(body: BodyRows, slot: SlotId, use: Moment): boolean;
    fill(this: mut<this>, body: BodyRows, slot: SlotId, by: Moment): void;
    nest(this: mut<this>, slot: SlotId): void;
    run(this: mut<this>, body: BodyRows, by: Moment): void;
    leave(this: mut<this>, body: BodyRows, slot: SlotId, scope: ScopeId): void;
}

export class Original implements ImplicitlyCopyable {
    readonly copy: OperationId;
    readonly place: PlaceId;
    readonly via: Run<OperationRow, ReadPool>;
    constructor(copy: OperationId, place: PlaceId, via: Run<OperationRow, ReadPool>) {
        design();
    }
}

export class Observation implements ImplicitlyCopyable {
    readonly producer: OperationId;
    readonly source: Original;
    constructor(producer: OperationId, source: Original) {
        design();
    }
}

export class Sources {
    constructor(code: Verified, access: SlotAccess) {
        design();
    }

    observe(this: mut<Sources>, id: OperationId, use: Use, pool: mut<Pool<ReadPool>>): Observation | null {
        design();
    }
}
