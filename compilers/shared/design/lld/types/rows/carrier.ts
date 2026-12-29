/** [lld]
 * Data and work: Storage, cell and word kind with element id
 * Excludes: wrapper recognition
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import { type Kind } from "../domains/domains.js";
import type { TypeId } from "./type-rows.js";

export class Block implements ImplicitlyCopyable {}
export class UnsafeCell implements ImplicitlyCopyable {}
export class Word implements ImplicitlyCopyable {}
export type CarrierKind = Block | UnsafeCell | Word;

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
