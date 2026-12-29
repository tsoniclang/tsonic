/** [lld]
 * Owns: What waits for one finalizer: the edges, grouped by equal state
 * Excludes: Decisions of a rule
 */

import { design } from "../../design.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { type Exit } from "../../core/operations/control.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Edge } from "../../core/bodies/edge.js";
import { type Reason } from "../../core/bodies/ways.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Recording } from "../state/recording.js";

export class Passage implements ImplicitlyCopyable {
    readonly edge: Edge;
    readonly exit: Exit | null;
    readonly failing: boolean;
    readonly closing: boolean;
    readonly failedEnd: boolean;

    constructor(edge: Edge, exit: Exit | null, closing: boolean, failedEnd: boolean) {
        design();
    }

    whole(): boolean {
        design();
    }
    closed(): Passage {
        design();
    }
    released(): Passage {
        design();
    }
}

export function passage(body: Body, edge: Edge, closing: boolean): Passage {
    design();
}

export function leaveReason(body: Body, id: OperationId, error: SlotId | null): Reason {
    design();
}

export class Departing implements ImplicitlyCopyable {
    readonly edge: Edge | null;
    readonly slot: SlotId | null;
    readonly failing: boolean;
    readonly closing: boolean;
    readonly waits: boolean;

    constructor(edge: Edge | null, slot: SlotId | null, failing: boolean, closing: boolean, waits: boolean) {
        design();
    }
}

export class Wait implements ImplicitlyCopyable {
    readonly guard: uint32;
    readonly departing: Departing;
    readonly recording: Recording;
    readonly state: uint32;
    readonly local: uint32;

    constructor(guard: uint32, departing: Departing, recording: Recording, state: uint32, local: uint32) {
        design();
    }

    caller(): uint32 {
        design();
    }
}

export class Arrival {
    readonly wait: Wait;
    callers: Uint32Vector;

    constructor(wait: Wait) {
        design();
    }
}

export function gather(all: mut<List<Wait>>, guard: uint32, start: uint32): List<Arrival> {
    design();
}
