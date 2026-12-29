/** [lld]
 * Owns: Project the matched flow points to starts, pending transfers and destinations
 * Excludes: Ownership and action order
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { Body } from "../../core/bodies/body.js";
import type { Facts, Outcome } from "../../core/bodies/verified.js";
import { type Reason } from "../../core/bodies/ways.js";
import { Context, type Destination, type RouteId, Start, type StartId, Waiting } from "../../core/bodies/release.js";
import { type OperationId } from "../../core/operations/operation.js";
import { type ScopeId } from "../../core/storage/marks.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type Points } from "../state/recording.js";
import type { Records } from "../places/records.js";

export class Groups<Row> {
    constructor(count: uint32) {
        design();
    }

    add(this: mut<Groups<Row>>, index: uint32, id: Id<Row>): void {
        design();
    }

    at(index: uint32): borrow<IdList<Row>, this> {
        design();
    }
}

export class Transfer implements ImplicitlyCopyable {
    readonly point: uint32;
    readonly reason: Reason;
    readonly to: Destination;
    readonly arrival: Context;
    readonly start: StartId | null;

    constructor(point: uint32, reason: Reason, to: Destination, arrival: Context, start: StartId | null) {
        design();
    }
}

export class Routes {
    private readonly body: borrow<Body, records>;
    private readonly points: borrow<Points, records>;
    operations: Groups<Start>;
    scopes: Groups<Start>;
    continuations: Groups<Waiting>;
    needsError: boolean;

    constructor(records: Records, error: SlotId, facts: mut<Facts>) {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): Transfer {
        design();
    }
    context(point: uint32): Context {
        design();
    }

    actionContext(facts: Facts, point: uint32): Context {
        design();
    }

    build(this: mut<Routes>, facts: mut<Facts>, outcomes: List<Outcome>): void {
        design();
    }

    scopeOf(id: OperationId): ScopeId {
        design();
    }

    atPoint(point: uint32): StartId | null {
        design();
    }

    transfer(point: uint32): RouteId {
        design();
    }
}
