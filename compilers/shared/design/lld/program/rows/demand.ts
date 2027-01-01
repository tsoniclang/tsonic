/** [lld]
 * Owns: Represent demand and index membership by checked identity
 * Excludes: Deciding reachability
 */

import { design } from "../../design.js";
import { Call, type Target } from "../../core/operations/call.js";
import { Id } from "../../base/identity/id.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { ClosureId, DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import { type owned, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { ModuleId } from "../../source/project.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { DriverBodies } from "./driver.js";
import type { BodyList } from "./body-list.js";
import type { Entry, ExportedAlias } from "./boundary.js";
import type { Program } from "./program.js";

export type Subject =
    TypeId | InstanceId | ClosureId | ExternalId | DeliveryId | ModuleConstantId | ConstantId | Id<ExportedAlias>;

export class Source implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly position: uint32;

    constructor(origin: Origin, position: uint32) {
        design();
    }
}

export class UseSite implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly home: ModuleId;
    readonly source: Source | null;
    readonly body: uint32 | null;
    readonly operation: OperationId | null;

    constructor(
        origin: Origin,
        home: ModuleId,
        source: Source | null,
        body: uint32 | null,
        operation: OperationId | null,
    ) {
        design();
    }
}

export class Demand implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly reason: string;
    readonly origin: Origin;
    readonly home: ModuleId;
    readonly source: Source | null;
    readonly body: uint32 | null;
    readonly operation: OperationId | null;

    constructor(subject: Subject, reason: owned<string>, at: UseSite) {
        design();
    }
}

export class DemandGraph {
    readonly program: borrow<Program, program>;
    readonly entries: borrow<List<Entry>, entries>;
    readonly rows: borrow<List<Demand>, rows>;

    constructor(program: Program, entries: List<Entry>, rows: List<Demand>) {
        design();
    }
}

export class DemandIndex {
    readonly driver: DriverBodies;

    constructor(graph: DemandGraph, bodies: BodyList, driver: DriverBodies, retained: List<UseSite>) {
        design();
    }

    // A pending task from this call needs an owner until awaited, transferred or closed.
    retainsTask(body: uint32, operation: OperationId): boolean {
        design();
    }

    choose(this: mut<DemandIndex>, body: uint32, operation: OperationId, target: InstanceId): void {
        design();
    }

    /** [lld] Selected private entry at a submission, absent for a direct bounded job. */
    job(body: uint32, operation: OperationId): InstanceId | null {
        design();
    }

    /** [lld] Substitute a private call only. The scoped external submission keeps its own target. */
    target(body: uint32, operation: OperationId, call: Call): Target {
        design();
    }

    call(body: uint32, operation: OperationId, row: Call): Call {
        design();
    }

    // First Code demand for a body. Its requester precedes it in discovery order.
    cause(number: uint32): uint32 | null {
        design();
    }

    body(number: uint32): boolean {
        design();
    }
    entry(id: InstanceId): boolean {
        design();
    }
    external(id: ExternalId): boolean {
        design();
    }
    /** [lld]
     * Give each demanded constant one position in order of first demand.
     * Keep original program identities at the boundary. Membership, position
     * and enumeration read the same index, with space proportional to demand.
     * Only ask for the position of a demanded constant.
     */
    constantCount(): uint32 {
        design();
    }
    constantAt(position: uint32): ConstantId {
        design();
    }
    constantPosition(id: ConstantId): uint32 {
        design();
    }
    constant(id: ConstantId): boolean {
        design();
    }
    delivery(id: DeliveryId): boolean {
        design();
    }
    ownsDelivery(id: DeliveryId): boolean {
        design();
    }
    release(type: TypeId): boolean {
        design();
    }
}
