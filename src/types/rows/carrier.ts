import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { TypeId } from "./type-rows.js";

// The representation is fixed by the kind. The element remains part of the type.
export class Block implements ImplicitlyCopyable {}
export class UnsafeCell implements ImplicitlyCopyable {}
export class Word implements ImplicitlyCopyable {}
export type CarrierKind = Block | UnsafeCell | Word;

export class Carrier implements ImplicitlyCopyable {
    readonly kind: CarrierKind;
    readonly element: TypeId;

    constructor(kind: CarrierKind, element: TypeId) {
        this.kind = kind;
        this.element = element;
    }
}
