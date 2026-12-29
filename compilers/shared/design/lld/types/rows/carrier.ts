/** [lld]
 * Data and work: Storage, cell and word kind with element id
 * Excludes: wrapper recognition
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import { type Kind } from "../domains/domains.js";
import type { TypeId } from "./type-rows.js";

class CarrierForm implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: CarrierForm): boolean {
        design();
    }
}

export type { CarrierForm };

export const carrierBlock = new CarrierForm("Block");
export const carrierUnsafeCell = new CarrierForm("UnsafeCell");
export const carrierWord = new CarrierForm("Word");

export function carrierKind(kind: Kind): CarrierForm | null {
    design();
}

export class Carrier implements ImplicitlyCopyable {
    readonly kind: CarrierForm;
    readonly element: TypeId;

    constructor(kind: CarrierForm, element: TypeId) {
        design();
    }
}
