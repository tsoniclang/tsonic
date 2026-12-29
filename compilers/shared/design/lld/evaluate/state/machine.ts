/** [lld]
 * Owns: `Machine`: what an evaluation keeps while it waits
 * Excludes: running it
 */

import { design } from "../../design.js";
import type { Block } from "../../core/storage/block.js";
import { type ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type ActionId, type FlagId, type Site, type WaitingId, type StartId } from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import { Calculation } from "../../types/domains/arithmetic.js";
import { type Activity, Departure, type Detached } from "./activity.js";
import { type CodeId, Frame } from "./frame.js";
import { Memory } from "./memory.js";
import { Trail } from "./outcome.js";
import type { Source } from "./source.js";
import { type ErrorValue, type ObjectId, type TrailId } from "./value.js";

export class Machine {
    memory: Memory;
    calculation: Calculation;
    current: OperationId | null;

    constructor() {
        design();
    }

    started(): boolean {
        design();
    }

    top(): Activity {
        design();
    }
    push(this: mut<Machine>, activity: Activity): void {
        design();
    }
    pop(this: mut<Machine>): Activity {
        design();
    }
    replace(this: mut<Machine>, activity: Activity): void {
        design();
    }

    frame(): Frame {
        design();
    }
    depth(): uint32 {
        design();
    }

    enter(this: mut<Machine>, source: Source, code: CodeId, slots: ObjectId, environment: ObjectId | null): void {
        design();
    }

    leave(this: mut<Machine>): void {
        design();
    }

    isSet(flag: FlagId): boolean {
        design();
    }

    open(this: mut<Machine>, scope: ScopeId, body: Block): void {
        design();
    }

    waiting(): WaitingId | null {
        design();
    }

    traversal(this: mut<Machine>, next: boolean): uint32 {
        design();
    }

    pass(this: mut<Machine>, site: StartId | ActionId): void {
        design();
    }

    find(code: Verified, at: Site): Departure {
        design();
    }

    depart(this: mut<Machine>, code: Verified, at: Site, detached: Detached | null, error: ErrorValue | null): void {
        design();
    }

    advance(this: mut<Machine>, source: Source): void {
        design();
    }

    blame(this: mut<Machine>, error: ErrorValue): void {
        design();
    }

    keepTrail(this: mut<Machine>, source: Source): TrailId {
        design();
    }

    trail(id: TrailId): borrow<Trail, this> {
        design();
    }
}
