/** [lld]
 * Owns: Value construction, unpacking, widening and compile-time syntax
 * Excludes: native layout
 */

import { design } from "../../design.js";
import { type TypeId, type PassingMode } from "../../types/rows/type-rows.js";
import type { QuotationId } from "../../types/formation/quotations.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { ClosureId, DeliveryId } from "../storage/key.js";
import type { Origin } from "../storage/origin.js";
import type { PlaceId, Taken } from "../storage/place.js";
import type { Run, BodyPool } from "../storage/run.js";
import type { SlotId } from "../storage/slot.js";

export class Begin implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly type: TypeId;

    constructor(result: SlotId, type: TypeId) {
        design();
    }
}

export class Complete implements ImplicitlyCopyable {
    readonly object: SlotId;

    constructor(object: SlotId) {
        design();
    }
}

export class ArrayBuild implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly type: TypeId;
    readonly elements: Run<Taken, BodyPool>;

    constructor(result: SlotId, type: TypeId, elements: Run<Taken, BodyPool>) {
        design();
    }
}

export class ArrayFill implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly type: TypeId;

    constructor(result: SlotId, type: TypeId) {
        design();
    }
}

export class Capture implements ImplicitlyCopyable {
    readonly value: SlotId;
    readonly source: PlaceId;
    readonly use: Origin;

    constructor(value: SlotId, source: PlaceId, use: Origin) {
        design();
    }
}

export class ClosureBuild implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly body: ClosureId;
    readonly captures: Run<Capture, BodyPool>;
    readonly exclusive: boolean;

    constructor(result: SlotId, body: ClosureId, captures: Run<Capture, BodyPool>, exclusive: boolean) {
        design();
    }
}

export class InterfaceBuild implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly delivery: DeliveryId;
    readonly value: SlotId;
    readonly access: PassingMode;

    constructor(result: SlotId, delivery: DeliveryId, value: SlotId, access: PassingMode) {
        design();
    }
}

export class Widen implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly from: TypeId;
    readonly to: TypeId;
    readonly value: Taken;

    constructor(result: SlotId, from: TypeId, to: TypeId, value: Taken) {
        design();
    }
}

export class Join implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly parts: Run<Taken, BodyPool>;

    constructor(result: SlotId, parts: Run<Taken, BodyPool>) {
        design();
    }
}

export class Quoted implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly type: TypeId;
    readonly quotation: QuotationId;

    constructor(result: SlotId, type: TypeId, quotation: QuotationId) {
        design();
    }
}

export type Build = Begin | Complete | ArrayBuild | ArrayFill | ClosureBuild | InterfaceBuild | Widen | Join | Quoted;
