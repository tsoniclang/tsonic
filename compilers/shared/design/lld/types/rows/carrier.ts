/** [lld]
 * Data and work: Storage, cell and word kind with element id
 * Excludes: wrapper recognition
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import { type Kind } from "../domains/domains.js";
import type { TypeId } from "./type-rows.js";

class CarrierKind implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: CarrierKind): boolean {
        design();
    }
}

export type { CarrierKind };

export const carrierBlock = new CarrierKind("Block");
export const carrierUnsafeCell = new CarrierKind("UnsafeCell");
export const carrierWord = new CarrierKind("Word");

export function carrierKind(kind: Kind): CarrierKind | null {
    design();
}

export class Carrier implements ImplicitlyCopyable {
    readonly kind: CarrierKind;
    readonly element: TypeId;

    constructor(kind: CarrierKind, element: TypeId) {
        design();
    }
}
