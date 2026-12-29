/** [lld]
 * Owns: The callee and the inputs of a call in one body
 * Excludes: What the call does
 */

import { design } from "../../design.js";
import { Fillers } from "../../core/bodies/fillers.js";
import { OperationInputs } from "../../core/bodies/inputs.js";
import type { Body } from "../../core/bodies/body.js";
import { type Call } from "../../core/operations/call.js";
import type { BodyId } from "../../core/storage/key.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, type origins, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Effects } from "./effects.js";
import type { Evidence } from "../state/evidence.js";

export class Asking implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Asking): boolean {
        design();
    }
}

export const askRight = new Asking("right");
export const askEffects = new Asking("effects");
export const askWays = new Asking("ways");
export const askAlways = new Asking("always");
export const askBefore = new Asking("before");

export class Course {
    readonly inputs: OperationInputs;
    readonly fillers: origins<Fillers, body>;
    readonly body: borrow<Body, body>;
    readonly effects: borrow<Effects, effects>;
    readonly evidence: borrow<Evidence, evidence>;

    constructor(body: Body, effects: Effects, evidence: Evidence, asking: Asking) {
        design();
    }

    judges(): boolean {
        design();
    }
    opens(): boolean {
        design();
    }

    always(): boolean {
        design();
    }
    before(): boolean {
        design();
    }

    fails(body: BodyId): boolean {
        design();
    }

    executionMayFail(slot: SlotId): boolean {
        design();
    }
    closeMayFail(slot: SlotId): boolean {
        design();
    }

    leaks(hook: BodyId): boolean {
        design();
    }
}

export function inputOf(body: Body, row: Call, position: uint32): Taken {
    design();
}

export function calleeOf(body: Body, row: Call): TypeId | null {
    design();
}
