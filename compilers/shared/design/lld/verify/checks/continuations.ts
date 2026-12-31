/** [lld]
 * Owns: Intern suspended transfers and recover their reason while checking protected regions
 * Excludes: Choosing releases
 */

import { design } from "../../design.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { type Edge } from "../../core/bodies/edge.js";
import { type Reason } from "../../core/bodies/ways.js";
import { type LoopNext } from "../../core/bodies/walk.js";
import type { Operation, OperationId } from "../../core/operations/operation.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type Departing } from "../effects/waiting.js";
import { Points, type Recording } from "../state/recording.js";

export function routeOf(edge: Edge | null): uint32 {
    design();
}

/** [lld] An escaping failure during close carries its error to the closer. Local control stays inside cleanup. */
export function waitingReason(body: Body, item: Departing): Reason {
    design();
}

export class Continuations {
    points: Points;
    here: uint32;

    constructor(body: Body, predecessors: boolean) {
        design();
    }

    frame(): uint32 {
        design();
    }

    child(this: mut<Continuations>, owner: OperationId, ordinal: uint32, frame: uint32): uint32 {
        design();
    }

    loop(this: mut<Continuations>, id: OperationId, to: LoopNext, frame: uint32): uint32 {
        design();
    }

    link(this: mut<Continuations>, to: uint32, route: uint32): void {
        design();
    }

    before(this: mut<Continuations>, id: OperationId): void {
        design();
    }

    prepare(this: mut<Continuations>, id: OperationId, operation: Operation): void {
        design();
    }

    finished(this: mut<Continuations>, id: OperationId): void {
        design();
    }

    start(this: mut<Continuations>, id: OperationId, ordinal: uint32, route: uint32): void {
        design();
    }

    leave(this: mut<Continuations>, edge: Edge): void {
        design();
    }

    failed(this: mut<Continuations>, scope: uint32): void {
        design();
    }

    exit(this: mut<Continuations>, edge: Edge): void {
        design();
    }

    close(this: mut<Continuations>, id: OperationId, outer: uint32): uint32 {
        design();
    }

    local(this: mut<Continuations>): uint32 {
        design();
    }

    wait(this: mut<Continuations>, id: OperationId, reason: Reason, resume: uint32, outer: uint32): uint32 {
        design();
    }

    enter(
        this: mut<Continuations>,
        id: OperationId,
        ordinal: uint32,
        reason: Reason,
        route: uint32,
        calls: Uint32Vector,
    ): void {
        design();
    }

    resume(this: mut<Continuations>, calls: Uint32Vector, route: uint32): void {
        design();
    }

    record(failed: boolean, closing: boolean): Recording {
        design();
    }
}
