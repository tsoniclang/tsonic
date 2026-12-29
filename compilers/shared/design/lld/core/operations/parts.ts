/** [lld]
 * Owns: `Unpack`, `UnpackList`
 * Excludes: `Split`, which is in part 17
 */

import { design } from "../../design.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { Run, BodyPool } from "../storage/run.js";
import type { Slot, SlotId } from "../storage/slot.js";
import { Split } from "./split.js";

export class Unpack implements ImplicitlyCopyable {
    readonly value: SlotId;
    readonly parts: Run<Slot, BodyPool>;

    constructor(value: SlotId, parts: Run<Slot, BodyPool>) {
        design();
    }
}

export class NamedElement implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly slot: SlotId;

    constructor(position: uint32, slot: SlotId) {
        design();
    }
}

export class OtherElements implements ImplicitlyCopyable {
    readonly skipped: SlotId | null;
    readonly tail: SlotId | null;

    constructor(skipped: SlotId | null, tail: SlotId | null) {
        design();
    }
}

export class UnpackList implements ImplicitlyCopyable {
    readonly value: SlotId;
    readonly count: SlotId | null;
    readonly width: uint32;
    readonly named: Run<NamedElement, BodyPool>;
    readonly others: OtherElements;

    constructor(
        value: SlotId,
        count: SlotId | null,
        width: uint32,
        named: Run<NamedElement, BodyPool>,
        others: OtherElements,
    ) {
        design();
    }
}

export type Parts = Unpack | UnpackList | Split;

export function partsOf(operation: Parts): SlotId {
    design();
}
