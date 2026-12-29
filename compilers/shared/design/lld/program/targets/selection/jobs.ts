/** [lld]
 * Owns: Follow original callable supplies through direct arguments and captures. Choose the checked job call at each
 *   submission.
 * Excludes: Launching jobs or reading a completed selection
 */

import { design } from "../../../design.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { InstanceId } from "../../../core/storage/key.js";
import type { Taken } from "../../../core/storage/place.js";
import { type SlotId } from "../../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../../platform/core.js";
import { type List } from "../../../platform/list.js";
import { type BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import type { DemandIndex, UseSite } from "../../rows/demand.js";
import type { Dispatch } from "./dispatch.js";
import type { Context } from "./cycles.js";
import type { Reached } from "./invocations.js";

export class SupplyScope {
    readonly bodies: borrow<BodyList, bodies>;
    readonly index: borrow<DemandIndex, index>;
    readonly dispatch: borrow<Dispatch, dispatch>;

    constructor(bodies: BodyList, index: DemandIndex, dispatch: Dispatch) {
        design();
    }
}

export class Supplier implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly source: OperationId | InstanceId;
    readonly value: Taken;
    readonly operation: OperationId | null;
    readonly position: uint32;

    constructor(
        body: uint32,
        source: OperationId | InstanceId,
        value: Taken,
        operation: OperationId | null,
        position: uint32,
    ) {
        design();
    }
}

export class SupplyGraph {
    constructor(program: Program, selection: SupplyScope) {
        design();
    }

    carriesJob(body: uint32, slot: SlotId): boolean {
        design();
    }

    resolve(program: Program, body: uint32, value: Taken): List<Supplier> | null {
        design();
    }
}

export class Jobs {
    issue: string | null;

    constructor() {
        design();
    }

    defer(this: mut<Jobs>, context: Context, target: InstanceId, site: UseSite): boolean {
        design();
    }

    count(): uint32 {
        design();
    }
    site(at: uint32): UseSite {
        design();
    }
    choice(at: uint32): InstanceId {
        design();
    }

    install(index: mut<DemandIndex>): void {
        design();
    }

    close(this: mut<Jobs>, context: Context, index: DemandIndex, dispatch: Dispatch, executor: Reached): void {
        design();
    }
}
